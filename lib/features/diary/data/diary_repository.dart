import 'package:dio/dio.dart';

import '../../../core/errors/error_mapper.dart';
import '../../../core/errors/failure.dart';
import '../../../core/formatting/money.dart';
import '../domain/diary_models.dart';
import 'diary_store.dart';

/// The diary, usable without a connection. A write goes to the outbox first
/// and leaves it only when the server has it. The phone picks the entry id,
/// so sending the same write twice changes nothing.
class DiaryRepository {
  DiaryRepository(this._dio, this._store);

  final Dio _dio;
  final DiaryStore _store;

  Future<DiaryMonth> month(DateTime day) async {
    final month = monthKey(day);
    await _flush();
    var isOffline = false;
    Map<String, dynamic>? data;
    try {
      final response = await _dio.get<Map<String, dynamic>>(
        '/me/work-diary',
        queryParameters: {'month': month},
      );
      final body = response.data?['data'];
      if (body is! Map) throw const FormatException('Missing response data');
      data = Map<String, dynamic>.from(body);
      await _store.writeMonth(month, data);
    } on Object catch (error) {
      final failure = ErrorMapper.from(error);
      if (!_isConnection(failure)) throw failure;
      isOffline = true;
      data = _store.readMonth(month);
    }
    return _build(month, data, isOffline: isOffline);
  }

  /// True when the server has it, false when it waits for a connection. A
  /// refusal (no subscription, invalid amount) is thrown and nothing is kept,
  /// so the form can still be corrected.
  Future<bool> save(DiaryEntry entry) => _write(entry.id, entry.toRequest());

  Future<bool> delete(String id) => _write(id, null);

  Future<bool> _write(String id, Map<String, dynamic>? body) async {
    final before = _store.readOutbox();
    await _store.writeOutbox({...before, id: body});
    try {
      await _send(id, body);
    } on Object catch (error) {
      final failure = ErrorMapper.from(error);
      if (_isConnection(failure)) return false;
      final outbox = _store.readOutbox();
      if (before.containsKey(id)) {
        outbox[id] = before[id];
      } else {
        outbox.remove(id);
      }
      await _store.writeOutbox(outbox);
      throw failure;
    }
    await _store.writeOutbox(_store.readOutbox()..remove(id));
    return true;
  }

  /// Sends what waited. An entry the server refuses stays, still marked as
  /// waiting, instead of disappearing without a word.
  Future<void> _flush() async {
    for (final MapEntry(key: id, value: body) in _store.readOutbox().entries) {
      try {
        await _send(id, body);
        await _store.writeOutbox(_store.readOutbox()..remove(id));
      } on Object catch (error) {
        if (_isConnection(ErrorMapper.from(error))) return;
      }
    }
  }

  Future<void> _send(String id, Map<String, dynamic>? body) => body == null
      ? _dio.delete<void>('/me/work-diary/$id')
      : _dio.put<Map<String, dynamic>>('/me/work-diary/$id', data: body);

  DiaryMonth _build(
    String month,
    Map<String, dynamic>? data, {
    required bool isOffline,
  }) {
    final outbox = _store.readOutbox();
    final items = data?['items'];
    final entries = [
      if (items is List)
        for (final item in items.whereType<Map>())
          if (!outbox.containsKey(item['id']))
            DiaryEntry.fromJson(Map<String, dynamic>.from(item)),
      for (final MapEntry(key: id, value: body) in outbox.entries)
        if (body != null && '${body['workDate']}'.startsWith(month))
          DiaryEntry.fromJson({...body, 'id': id}).copyWith(isPending: true),
    ]..sort((a, b) => b.workDate.compareTo(a.workDate));
    final previous = data?['previousMonth'];
    return DiaryMonth(
      entries: entries,
      isOffline: isOffline,
      previousAmount: Money.parseOrZero(
        previous is Map ? previous['amountPoisha'] : null,
      ),
    );
  }

  static bool _isConnection(Failure failure) => const {
    FailureKind.network,
    FailureKind.timeout,
    FailureKind.server,
  }.contains(failure.kind);
}
