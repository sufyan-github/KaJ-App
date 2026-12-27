import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// News on the phone while the app is closed.
///
/// Off in a browser and in builds without the four FIREBASE_ values; then
/// the bell inside the app is all there is, and nothing here does anything.
class PhoneNews {
  const PhoneNews();

  static const _projectId = String.fromEnvironment('FIREBASE_PROJECT_ID');
  static const _appId = String.fromEnvironment('FIREBASE_APP_ID');
  static const _apiKey = String.fromEnvironment('FIREBASE_API_KEY');
  static const _senderId = String.fromEnvironment('FIREBASE_SENDER_ID');

  bool get isAvailable =>
      !kIsWeb &&
      defaultTargetPlatform == TargetPlatform.android &&
      _projectId.isNotEmpty &&
      _appId.isNotEmpty &&
      _apiKey.isNotEmpty &&
      _senderId.isNotEmpty;

  Future<void> start() async {
    if (Firebase.apps.isNotEmpty) return;
    await Firebase.initializeApp(
      options: const FirebaseOptions(
        apiKey: _apiKey,
        appId: _appId,
        messagingSenderId: _senderId,
        projectId: _projectId,
      ),
    );
  }

  Future<bool> isAllowed() async =>
      _allows(await FirebaseMessaging.instance.getNotificationSettings());

  /// Shows the phone's own question, once; afterwards only settings help.
  Future<bool> ask() async =>
      _allows(await FirebaseMessaging.instance.requestPermission());

  static bool _allows(NotificationSettings settings) =>
      settings.authorizationStatus == AuthorizationStatus.authorized ||
      settings.authorizationStatus == AuthorizationStatus.provisional;

  /// The address of this phone, now and whenever it changes.
  Stream<String> addresses() async* {
    // The server sends to tokens. The newer registration by installation ID
    // is off by default and would turn these two calls off.
    // ignore: deprecated_member_use
    final now = await FirebaseMessaging.instance.getToken();
    if (now != null) yield now;
    // ignore: deprecated_member_use
    yield* FirebaseMessaging.instance.onTokenRefresh;
  }

  /// News that arrive while the app is open.
  Stream<void> arrived() => FirebaseMessaging.onMessage.map((_) {});

  /// News that were tapped, the one that opened the app first.
  Stream<Map<String, dynamic>> opened() async* {
    final first = await FirebaseMessaging.instance.getInitialMessage();
    if (first != null) yield first.data;
    yield* FirebaseMessaging.onMessageOpenedApp.map((message) => message.data);
  }
}

final phoneNewsProvider = Provider<PhoneNews>((ref) => const PhoneNews());

/// Null while unknown or where there is nothing to allow.
final phoneNewsAllowedProvider = FutureProvider<bool?>((ref) async {
  final news = ref.watch(phoneNewsProvider);
  if (!news.isAvailable) return null;
  await news.start();
  return news.isAllowed();
});
