import 'dart:convert';

import 'package:hive_ce_flutter/hive_flutter.dart';

/// Per-person, so sign-out empties it with the other personal boxes.
const diaryBoxName = 'kaaj_work_diary';

/// What the phone keeps of the diary: the last answer for each month, and
/// writes the server has not taken yet.
abstract class DiaryStore {
  Map<String, dynamic>? readMonth(String month);
  Future<void> writeMonth(String month, Map<String, dynamic> data);

  /// Entry id to the request body still to send; null means "delete it".
  Map<String, Map<String, dynamic>?> readOutbox();
  Future<void> writeOutbox(Map<String, Map<String, dynamic>?> outbox);
}

class HiveDiaryStore implements DiaryStore {
  const HiveDiaryStore(this._box);

  final Box<dynamic> _box;

  static const _outbox = 'outbox';

  @override
  Map<String, dynamic>? readMonth(String month) => _read('month:$month');

  @override
  Future<void> writeMonth(String month, Map<String, dynamic> data) =>
      _box.put('month:$month', jsonEncode(data));

  @override
  Map<String, Map<String, dynamic>?> readOutbox() => {
    for (final MapEntry(:key, :value) in (_read(_outbox) ?? const {}).entries)
      key: value is Map ? Map<String, dynamic>.from(value) : null,
  };

  @override
  Future<void> writeOutbox(Map<String, Map<String, dynamic>?> outbox) =>
      _box.put(_outbox, jsonEncode(outbox));

  Map<String, dynamic>? _read(String key) {
    final raw = _box.get(key);
    if (raw is! String) return null;
    final value = jsonDecode(raw);
    return value is Map ? Map<String, dynamic>.from(value) : null;
  }
}

class MemoryDiaryStore implements DiaryStore {
  final _months = <String, Map<String, dynamic>>{};
  var _outbox = <String, Map<String, dynamic>?>{};

  @override
  Map<String, dynamic>? readMonth(String month) => _months[month];

  @override
  Future<void> writeMonth(String month, Map<String, dynamic> data) async =>
      _months[month] = data;

  @override
  Map<String, Map<String, dynamic>?> readOutbox() => {..._outbox};

  @override
  Future<void> writeOutbox(Map<String, Map<String, dynamic>?> outbox) async =>
      _outbox = {...outbox};
}
