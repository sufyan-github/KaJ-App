import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/localization/work_words.dart';
import '../../../core/permissions/permission_gateway.dart';
import '../../../core/push/phone_news.dart';
import '../../../core/routing/app_router.dart';
import '../../../core/theme/app_theme.dart';
import '../../auth/presentation/controllers/auth_providers.dart';
import '../../jobs/presentation/controllers/jobs_providers.dart';
import '../domain/app_notification.dart';
import 'controllers/notifications_providers.dart';
import 'work_route.dart';

/// Keeps the server told where this phone is, and opens the page of the news
/// that was tapped. Lives on the home screen: only signed-in people have one.
class PhoneNewsHost extends ConsumerStatefulWidget {
  const PhoneNewsHost({super.key});

  @override
  ConsumerState<PhoneNewsHost> createState() => _PhoneNewsHostState();
}

class _PhoneNewsHostState extends ConsumerState<PhoneNewsHost> {
  final _listening = <StreamSubscription<Object?>>[];

  @override
  void initState() {
    super.initState();
    _start();
  }

  Future<void> _start() async {
    final news = ref.read(phoneNewsProvider);
    if (!news.isAvailable) return;
    try {
      await news.start();
      if (!mounted) return;
      void failed(Object _) {}
      _listening
        ..add(news.addresses().listen(_register, onError: failed))
        ..add(
          news.arrived().listen((_) {
            if (!mounted) return;
            ref
              ..invalidate(notificationsProvider)
              ..invalidate(workProvider);
          }, onError: failed),
        )
        ..add(news.opened().listen(_open, onError: failed));
    } on Object {
      // Without Google's services the bell inside the app still works.
    }
  }

  Future<void> _register(String address) async {
    try {
      await ref
          .read(dioProvider)
          .post<void>(
            '/auth/devices',
            data: {'platform': 'ANDROID', 'fcmToken': address},
          );
    } on Object {
      // Told again the next time the app opens.
    }
  }

  Future<void> _open(Map<String, dynamic> data) async {
    final item = AppNotification.fromJson({
      'id': data['notificationId'] ?? '',
      'type': data['type'],
      'deepLink': data['deepLink'],
      'payload': data,
    });
    final page = await workRouteFor(ref, item) ?? item.route;
    if (!mounted) return;
    if (item.id.isNotEmpty) {
      unawaited(
        ref.read(notificationsRepositoryProvider).markRead(item.id).then<void>((
          _,
        ) {
          if (mounted) ref.invalidate(notificationsProvider);
        }, onError: (_) {}),
      );
    }
    unawaited(context.push(page ?? AppRoutes.notifications));
  }

  @override
  void dispose() {
    for (final item in _listening) {
      item.cancel();
    }
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => const SizedBox.shrink();
}

/// Asked where it matters: on the page that says "we will tell you".
class AllowPhoneNews extends ConsumerWidget {
  const AllowPhoneNews({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    if (ref.watch(phoneNewsAllowedProvider).valueOrNull != false) {
      return const SizedBox.shrink();
    }
    final w = WorkWords.of(context);
    return Card(
      key: const ValueKey('allow-phone-news'),
      margin: const EdgeInsets.only(bottom: KSpacing.md),
      child: Padding(
        padding: const EdgeInsets.all(KSpacing.md),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Icon(
                  Icons.notifications_active_rounded,
                  color: KColors.primary,
                ),
                const SizedBox(width: KSpacing.sm),
                Expanded(
                  child: Text(
                    w.allowNews,
                    style: Theme.of(context).textTheme.bodyLarge,
                  ),
                ),
              ],
            ),
            const SizedBox(height: KSpacing.sm),
            FilledButton(
              onPressed: () async {
                final allowed = await ref.read(phoneNewsProvider).ask();
                // Refused before: the phone no longer asks by itself.
                if (!allowed) await const PermissionGateway().openSettings();
                ref.invalidate(phoneNewsAllowedProvider);
              },
              child: Text(w.allowNewsButton),
            ),
          ],
        ),
      ),
    );
  }
}
