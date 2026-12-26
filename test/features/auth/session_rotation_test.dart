import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:kaaj/core/config/app_environment.dart';
import 'package:kaaj/core/network/api_client.dart';
import 'package:kaaj/core/storage/session_token_store.dart';
import 'package:kaaj/features/auth/data/datasources/auth_remote_data_source.dart';
import 'package:kaaj/features/auth/data/repositories/auth_repository_impl.dart';

/// Like the real server: a refresh token works once, and showing a used one
/// again ends the whole session.
class _RotatingServer implements HttpClientAdapter {
  String? valid = 'r0';
  int refreshes = 0;

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    if (options.path.endsWith('/auth/refresh')) {
      final sent = (options.data as Map)['refreshToken'];
      refreshes++;
      if (sent != valid) {
        valid = null;
        return _json(401, {
          'error': {'code': 'REFRESH_REUSE_DETECTED'},
        });
      }
      valid = 'r$refreshes';
      final next = {'accessToken': 'a$refreshes', 'refreshToken': valid};
      await Future<void>.delayed(const Duration(milliseconds: 20));
      return _json(201, {'data': next});
    }
    final signedIn = options.headers['Authorization'] != null;
    return _json(signedIn ? 200 : 401, {'data': <String, Object>{}});
  }

  ResponseBody _json(int status, Object body) => ResponseBody.fromString(
    jsonEncode(body),
    status,
    headers: {
      Headers.contentTypeHeader: [Headers.jsonContentType],
    },
  );

  @override
  void close({bool force = false}) {}
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  late _RotatingServer server;
  late SessionTokenStore tokens;
  late Dio dio;
  late AuthRepositoryImpl repository;
  var expired = 0;

  setUp(() {
    FlutterSecureStorage.setMockInitialValues({'auth.refresh_token': 'r0'});
    server = _RotatingServer();
    tokens = SessionTokenStore(const FlutterSecureStorage());
    expired = 0;
    tokens.sessionExpired.listen((_) => expired++);
    dio = ApiClient(
      environment: const AppEnvironment(
        flavor: AppFlavor.dev,
        apiBaseUrl: 'https://kaaj.test/api/v1',
        sentryDsn: '',
      ),
      tokenStore: tokens,
      httpClientAdapter: server,
    ).dio;
    repository = AuthRepositoryImpl(AuthRemoteDataSource(dio), tokens);
  });

  test('opening the app renews the login once, whoever asks', () async {
    final results = await Future.wait<Object?>([
      repository.restoreSession(),
      dio.get<Object?>('/notifications').then((r) => r.statusCode),
      tokens.refreshAccessToken(),
    ]);

    expect(results, [true, 200, 'a1']);
    expect(server.refreshes, 1);
    expect(expired, 0);
    expect(await tokens.readRefreshToken(), server.valid);
  });

  test('a renewal that starts just after another uses the new token', () async {
    for (var delay = 0; delay < 40; delay += 4) {
      final first = repository.restoreSession();
      await Future<void>.delayed(Duration(milliseconds: delay));
      final second = tokens.refreshAccessToken();
      expect(await first, isTrue);
      expect(await second, isNotNull);
    }
    expect(expired, 0);
    expect(await tokens.readRefreshToken(), server.valid);
  });
}
