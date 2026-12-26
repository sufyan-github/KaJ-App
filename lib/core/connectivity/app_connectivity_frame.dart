import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../l10n/generated/app_localizations.dart';
import '../widgets/k_offline_banner.dart';
import 'connectivity_service.dart';

/// Hosts the app-wide offline banner.
///
/// The banner stands above the app and moves it down. Painted over the app it
/// covered what every page has at the top: back, log in, the title.
class AppConnectivityFrame extends ConsumerWidget {
  const AppConnectivityFrame({required this.child, super.key});

  final Widget child;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final isOnline = ref.watch(isOnlineProvider).valueOrNull ?? true;
    final media = MediaQuery.of(context);
    return Column(
      children: [
        AnimatedSize(
          duration: const Duration(milliseconds: 220),
          curve: Curves.easeOut,
          alignment: Alignment.bottomCenter,
          child: isOnline
              ? const SizedBox(width: double.infinity)
              : KOfflineBanner(
                  message: AppLocalizations.of(context).offlineBanner,
                ),
        ),
        Expanded(
          // Always here, so that the app keeps its state. The banner already
          // stands clear of the status bar.
          child: MediaQuery(
            data: isOnline ? media : media.removePadding(removeTop: true),
            child: child,
          ),
        ),
      ],
    );
  }
}
