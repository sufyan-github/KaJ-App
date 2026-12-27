import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../notifications/domain/app_notification.dart';
import '../../../notifications/presentation/controllers/notifications_providers.dart';
import '../../../notifications/presentation/work_route.dart';

/// Opens the page of the newest unread booking news by itself, once: people
/// who do not know the bell still see that somebody is calling them.
class HomeNews extends ConsumerStatefulWidget {
  const HomeNews({super.key});

  @override
  ConsumerState<HomeNews> createState() => _HomeNewsState();
}

class _HomeNewsState extends ConsumerState<HomeNews> {
  final _shown = <String>{};
  bool _opening = false;

  Future<void> _open(AppNotification item) async {
    _opening = true;
    _shown.add(item.id);
    try {
      final page = await workRouteFor(ref, item);
      // Not over another page, a dialog or a form being filled in.
      final isInFront = mounted && (ModalRoute.of(context)?.isCurrent ?? true);
      if (page == null || !isInFront) return;
      await ref.read(notificationsRepositoryProvider).markRead(item.id);
      if (!mounted) return;
      ref.invalidate(notificationsProvider);
      await context.push(page);
    } on Object {
      // The bell still shows it.
    } finally {
      _opening = false;
    }
  }

  @override
  Widget build(BuildContext context) {
    final inbox = ref.watch(notificationsProvider).valueOrNull;
    final news = inbox?.items
        .where(
          (item) =>
              !item.isRead &&
              urgentWorkNews.contains(item.type) &&
              !_shown.contains(item.id),
        )
        .firstOrNull;
    if (news != null && !_opening) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted && !_opening && !_shown.contains(news.id)) _open(news);
      });
    }
    return const SizedBox.shrink();
  }
}
