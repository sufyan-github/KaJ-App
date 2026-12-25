import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/localization/kaaj_localizations.dart';
import '../../core/routing/app_router.dart';
import '../../core/routing/return_to.dart';
import '../../core/theme/app_theme.dart';
import '../../core/widgets/k_localized_text.dart';
import '../../core/widgets/k_primary_button.dart';
import '../../core/widgets/language_menu.dart';

/// The first screen of the app: pictures of many kinds of work, so that a
/// tutor, a mason and a developer each find themselves, and two ways on.
class WelcomeScreen extends ConsumerWidget {
  const WelcomeScreen({super.key});

  /// Room the words and buttons need below the pictures, at normal text.
  static const _wordsHeight = 300.0;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final words = _Words(
      onStart: () {
        ref.read(returnToProvider).forget();
        context.push(AppRoutes.register);
      },
      onLogin: () {
        ref.read(returnToProvider).forget();
        context.push(AppRoutes.phone);
      },
      onLook: () => context.push(AppRoutes.browse),
    );
    return Scaffold(
      body: SafeArea(
        child: LayoutBuilder(
          builder: (context, constraints) {
            if (constraints.maxWidth >= 840) {
              return Center(
                child: ConstrainedBox(
                  constraints: const BoxConstraints(
                    maxWidth: 1040,
                    maxHeight: 640,
                  ),
                  child: Row(
                    children: [
                      const Expanded(child: _Pictures()),
                      const SizedBox(width: 48),
                      Expanded(
                        child: Center(
                          child: SingleChildScrollView(
                            child: Column(children: [const _Brand(), words]),
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              );
            }
            final scale = MediaQuery.textScalerOf(context).scale(16) / 16;
            final pictures = (constraints.maxHeight - 60 - _wordsHeight * scale)
                .clamp(230.0, 640.0);
            return SingleChildScrollView(
              child: Center(
                child: ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: 480),
                  child: Column(
                    children: [
                      const _Brand(),
                      SizedBox(height: pictures, child: const _Pictures()),
                      words,
                    ],
                  ),
                ),
              ),
            );
          },
        ),
      ),
    );
  }
}

class _Brand extends StatelessWidget {
  const _Brand();

  @override
  Widget build(BuildContext context) => SizedBox(
    height: 60,
    child: Padding(
      padding: const EdgeInsets.only(left: 20, right: 8),
      child: Row(
        children: [
          ClipRRect(
            borderRadius: BorderRadius.circular(10),
            child: Image.asset(
              'assets/images/logo.webp',
              width: 36,
              height: 36,
              excludeFromSemantics: true,
            ),
          ),
          const SizedBox(width: 10),
          Text(
            'KAAJ',
            textScaler: TextScaler.noScaling,
            style: Theme.of(
              context,
            ).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w700),
          ),
          const Spacer(),
          const LanguageMenu(),
        ],
      ),
    ),
  );
}

class _Words extends StatelessWidget {
  const _Words({
    required this.onStart,
    required this.onLogin,
    required this.onLook,
  });

  final VoidCallback onLogin;
  final VoidCallback onLook;
  final VoidCallback onStart;

  @override
  Widget build(BuildContext context) {
    final style = Theme.of(context).textTheme;
    return Padding(
      padding: const EdgeInsets.fromLTRB(22, 14, 22, 10),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Semantics(
            header: true,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                for (final line in const ['কাজ লাগবে?', 'কাজের মানুষ লাগবে?'])
                  KLocalizedText(
                    line,
                    style: style.displayLarge?.copyWith(
                      fontSize: 28,
                      height: 1.25,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
              ],
            ),
          ),
          const SizedBox(height: 4),
          KLocalizedText(
            'রাজশাহীতে সব ধরনের কাজ, এক অ্যাপে।',
            style: style.bodyLarge?.copyWith(color: KColors.textSecondary),
          ),
          const SizedBox(height: 14),
          KPrimaryButton(
            key: const ValueKey('welcome-start'),
            icon: Icons.call_outlined,
            label: 'মোবাইল নম্বর দিয়ে শুরু করুন',
            onPressed: onStart,
          ),
          const SizedBox(height: 10),
          OutlinedButton(
            key: const ValueKey('welcome-look'),
            onPressed: onLook,
            child: const KLocalizedText('আগে ঘুরে দেখি'),
          ),
          TextButton(
            key: const ValueKey('welcome-login'),
            onPressed: onLogin,
            child: const KLocalizedText('অ্যাকাউন্ট আছে, লগইন'),
          ),
          KLocalizedText(
            'সাইন আপ করলে দিনে ৳২.৭৮, যেকোনো সময় বন্ধ',
            textAlign: TextAlign.center,
            style: style.bodySmall,
          ),
        ],
      ),
    );
  }
}

/// Eight kinds of work in three columns. The heights are shares, so the
/// whole picture fits any phone.
class _Pictures extends StatelessWidget {
  const _Pictures();

  static const _columns = <List<({String file, String label, int share})>>[
    [
      (file: 'tuition', label: 'টিউশন', share: 150),
      (file: 'iot', label: 'IoT ও হার্ডওয়্যার', share: 132),
      (file: 'carry', label: 'মাল তোলা', share: 150),
    ],
    [
      (file: 'home', label: 'বাসার সেবা', share: 190),
      (file: 'construction', label: 'নির্মাণ', share: 242),
    ],
    [
      (file: 'digital', label: 'ডিজিটাল', share: 132),
      (file: 'delivery', label: 'ডেলিভারি', share: 150),
      (file: 'electric', label: 'বিদ্যুৎ', share: 150),
    ],
  ];

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(horizontal: 12),
    child: Row(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        for (final (index, column) in _columns.indexed) ...[
          if (index > 0) const SizedBox(width: 7),
          Expanded(
            child: Column(
              children: [
                for (final (row, item) in column.indexed) ...[
                  if (row > 0) const SizedBox(height: 7),
                  Expanded(
                    flex: item.share,
                    child: _Picture(file: item.file, label: item.label),
                  ),
                ],
              ],
            ),
          ),
        ],
      ],
    ),
  );
}

class _Picture extends StatelessWidget {
  const _Picture({required this.file, required this.label});

  final String file;
  final String label;

  @override
  Widget build(BuildContext context) => ClipRRect(
    borderRadius: BorderRadius.circular(15),
    child: Stack(
      fit: StackFit.expand,
      children: [
        // Seen while the picture is on its way over a slow connection.
        const ColoredBox(color: KColors.surfaceAlt),
        Image.asset(
          'assets/images/welcome/$file.webp',
          fit: BoxFit.cover,
          excludeFromSemantics: true,
        ),
        Positioned(
          left: 6,
          right: 6,
          bottom: 6,
          child: Align(
            alignment: Alignment.bottomLeft,
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 1),
              decoration: BoxDecoration(
                color: KColors.surface.withValues(alpha: .94),
                borderRadius: BorderRadius.circular(9),
              ),
              // Fits its picture at any text size.
              child: FittedBox(
                fit: BoxFit.scaleDown,
                child: Text(
                  KaajLocalizations.text(context, label),
                  maxLines: 1,
                  style: Theme.of(context).textTheme.labelMedium?.copyWith(
                    fontWeight: FontWeight.w600,
                    height: 1.5,
                  ),
                ),
              ),
            ),
          ),
        ),
      ],
    ),
  );
}
