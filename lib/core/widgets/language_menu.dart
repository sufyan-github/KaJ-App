import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../localization/kaaj_localizations.dart';
import '../localization/locale_controller.dart';

/// Changes the app's language, on the screens before signing in.
class LanguageMenu extends ConsumerWidget {
  const LanguageMenu({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) => PopupMenuButton<String>(
    tooltip: KaajLocalizations.text(context, 'অ্যাপের ভাষা'),
    icon: const Icon(Icons.language_rounded),
    onSelected: (value) =>
        ref.read(localeControllerProvider.notifier).setLocale(Locale(value)),
    itemBuilder: (context) => const [
      PopupMenuItem(value: 'bn', child: Text('বাংলা')),
      PopupMenuItem(value: 'en', child: Text('English')),
    ],
  );
}
