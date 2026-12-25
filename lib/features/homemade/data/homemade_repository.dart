import 'package:dio/dio.dart';
import 'package:uuid/uuid.dart';

import '../../../core/errors/error_mapper.dart';
import '../../../core/formatting/money.dart';
import '../../../core/network/paged_list.dart';
import '../domain/homemade_models.dart';

/// Home-made products and orders. A guest reads through `/browse/homemade`,
/// which answers without an account.
class HomemadeRepository {
  const HomemadeRepository(this._dio);

  final Dio _dio;

  Future<List<HomemadeKind>> kinds() => _guard(() async {
    final body = await _get('/browse/homemade/kinds');
    return _items(body, HomemadeKind.fromJson);
  });

  Future<PagedList<HomemadeProduct>> products({
    required bool isGuest,
    String? kindId,
    String? search,
    String? cursor,
  }) => _guard(() async {
    final body = await _get(
      isGuest ? '/browse/homemade' : '/homemade/products',
      {'kindId': ?kindId, 'q': ?search, 'cursor': ?cursor},
    );
    return PagedList(
      _items(body, HomemadeProduct.fromJson),
      nextCursor: PagedList.cursorFrom(body),
    );
  });

  Future<List<HomemadeProduct>> nearby() => _guard(
    () async =>
        _items(await _get('/homemade/nearby'), HomemadeProduct.fromJson),
  );

  Future<HomemadeProduct> product(String id, {required bool isGuest}) => _guard(
    () async => HomemadeProduct.fromJson(
      _data(
        await _get(isGuest ? '/browse/homemade/$id' : '/homemade/products/$id'),
      ),
    ),
  );

  Future<HomemadeShop> shop() => _guard(
    () async => HomemadeShop.fromJson(_data(await _get('/homemade/shop'))),
  );

  Future<HomemadeShop> saveShop({
    required String about,
    required bool womenBuyersOnly,
    required DateTime? pausedUntil,
  }) => _guard(() async {
    final response = await _dio.put<Map<String, dynamic>>(
      '/homemade/shop',
      data: {
        'about': about,
        'womenBuyersOnly': womenBuyersOnly,
        'pausedUntil': pausedUntil == null ? null : dayText(pausedUntil),
      },
    );
    return HomemadeShop.fromJson(_data(response.data));
  });

  Future<void> savePayout(HomemadePayout payout) => _guard(
    () => _dio.put<Map<String, dynamic>>(
      '/homemade/shop/payout',
      data: payout.toJson(),
    ),
  );

  /// Creates a product, or replaces the one with [id].
  Future<void> saveProduct(
    Map<String, dynamic> body, {
    required String actionKey,
    String? id,
  }) => _guard(() async {
    if (id == null) {
      await _dio.post<Map<String, dynamic>>(
        '/homemade/products',
        data: body,
        options: _once(actionKey),
      );
    } else {
      await _dio.put<Map<String, dynamic>>(
        '/homemade/products/$id',
        data: body,
      );
    }
  });

  Future<void> removeProduct(String id) =>
      _guard(() => _dio.delete<Map<String, dynamic>>('/homemade/products/$id'));

  Future<HomemadeOrder> order(
    String productId,
    Map<String, dynamic> body, {
    required String actionKey,
  }) => _guard(() async {
    final response = await _dio.post<Map<String, dynamic>>(
      '/homemade/products/$productId/orders',
      data: body,
      options: _once(actionKey),
    );
    return HomemadeOrder.fromJson(_data(response.data));
  });

  Future<PagedList<HomemadeOrder>> orders({
    required bool selling,
    String? cursor,
  }) => _guard(() async {
    final body = await _get('/homemade/orders', {
      'side': selling ? 'selling' : 'buying',
      'cursor': ?cursor,
    });
    return PagedList(
      _items(body, HomemadeOrder.fromJson),
      nextCursor: PagedList.cursorFrom(body),
    );
  });

  Future<HomemadeOrder> orderById(String id) => _guard(
    () async =>
        HomemadeOrder.fromJson(_data(await _get('/homemade/orders/$id'))),
  );

  Future<HomemadeOrder> offer(
    String id, {
    required Money total,
    required DateTime readyBy,
    required String note,
  }) => _step(id, 'offer', {
    'totalPoisha': '${total.poisha}',
    'readyBy': dayText(readyBy),
    if (note.isNotEmpty) 'note': note,
  });

  /// Sends what the buyer saw, so an offer changed meanwhile is refused.
  Future<HomemadeOrder> agree(String id, HomemadeOffer offer) => _step(
    id,
    'agree',
    {'totalPoisha': '${offer.total.poisha}', 'readyBy': dayText(offer.readyBy)},
  );

  Future<HomemadeOrder> decline(String id, String reason) =>
      _step(id, 'decline', {if (reason.isNotEmpty) 'reason': reason});

  Future<HomemadeOrder> cancel(String id, String reason) =>
      _step(id, 'cancel', {if (reason.isNotEmpty) 'reason': reason});

  Future<HomemadeOrder> ready(String id) => _step(id, 'ready');

  Future<HomemadeOrder> received(String id) => _step(id, 'received');

  Future<HomemadeOrder> handOver(String id) => _step(id, 'hand-over');

  Future<HomemadeOrder> start(String id) => _step(id, 'start');

  Future<HomemadeOrder> problem(String id, String note) =>
      _step(id, 'problem', {'note': note});

  Future<HomemadeOrder> pay(
    String id,
    HomemadePaymentKind kind, {
    required String trxId,
    required String senderNumber,
  }) => _step(
    id,
    kind == HomemadePaymentKind.advance ? 'pay-advance' : 'pay-rest',
    {'trxId': trxId, 'senderNumber': senderNumber},
  );

  Future<HomemadeOrder> review(String id, int rating, String text) => _step(
    id,
    'review',
    {'rating': rating, if (text.isNotEmpty) 'review': text},
  );

  Future<HomemadeOrder> _step(
    String id,
    String name, [
    Map<String, dynamic> body = const {},
  ]) => _guard(() async {
    final response = await _dio.post<Map<String, dynamic>>(
      '/homemade/orders/$id/$name',
      data: body,
    );
    return HomemadeOrder.fromJson(_data(response.data));
  });

  Future<Map<String, dynamic>?> _get(
    String path, [
    Map<String, String> query = const {},
  ]) async =>
      (await _dio.get<Map<String, dynamic>>(path, queryParameters: query)).data;

  static Options _once(String key) =>
      Options(headers: {'Idempotency-Key': 'homemade-$key'});

  static Map<String, dynamic> _data(Map<String, dynamic>? body) =>
      switch (body?['data']) {
        final Map<dynamic, dynamic> data => Map<String, dynamic>.from(data),
        _ => throw const FormatException('Missing response data'),
      };

  static List<T> _items<T>(
    Map<String, dynamic>? body,
    T Function(Map<String, dynamic>) parse,
  ) => [
    for (final item in (_data(body)['items'] as List).whereType<Map>())
      parse(Map<String, dynamic>.from(item)),
  ];

  static Future<T> _guard<T>(Future<T> Function() run) async {
    try {
      return await run();
    } on Object catch (error) {
      throw ErrorMapper.from(error);
    }
  }
}

String newActionKey() => const Uuid().v4();
