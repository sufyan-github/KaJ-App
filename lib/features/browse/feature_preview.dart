import 'package:flutter/material.dart';

import '../../core/formatting/kaaj_format.dart';
import '../../core/formatting/money.dart';
import '../../core/localization/kaaj_localizations.dart';
import '../../core/routing/app_router.dart';
import '../../core/theme/app_theme.dart';
import '../../core/widgets/k_localized_text.dart';
import '../../core/widgets/k_primary_button.dart';

typedef GuestFeatureRow = ({String title, String note, int? taka});

/// A part of the app a guest can look into before signing up. Every name and
/// number in it is made up, and the page says so.
enum GuestFeature {
  diary(
    icon: Icons.menu_book_rounded,
    title: 'কাজের খাতা',
    line: 'আয় আর বাকির হিসাব',
    route: AppRoutes.workDiary,
    action: 'নিজের খাতা খুলুন',
    figureLabel: 'এই মাসের আয়',
    figureTaka: 8400,
    rows: [
      (title: 'দুই ঘরে রং', note: 'টাকা পেয়েছেন', taka: 2000),
      (title: 'ফ্যান লাগানো', note: 'টাকা বাকি', taka: 500),
      (title: 'গণিত পড়ানো', note: 'টাকা পেয়েছেন', taka: 3000),
    ],
    points: [
      'কে কত টাকা বাকি রেখেছে, মনে রাখা',
      'ওভারটাইম আর খরচ লেখা',
      'মাস শেষে মোট আয় দেখা',
    ],
  ),
  workCard(
    icon: Icons.badge_outlined,
    title: 'ওয়ার্ক কার্ড',
    line: 'আপনার কাজের পরিচয়পত্র',
    route: AppRoutes.workCard,
    action: 'নিজের কার্ড বানান',
    figureLabel: 'ইলেকট্রিশিয়ান',
    figureText: 'রফিক ইসলাম',
    rows: [
      (title: 'পরিচয় যাচাই করা', note: 'NID দেখে', taka: null),
      (title: 'শেষ করা কাজ ১৪টি', note: 'KAAJ-এর হিসাব থেকে', taka: null),
      (
        title: 'রেটিং ৪.৮',
        note: 'যাঁদের কাজ করেছেন, তাঁদের দেওয়া',
        taka: null,
      ),
    ],
    points: [
      'ছবি, রেটিং আর সার্টিফিকেট এক কার্ডে',
      'QR স্ক্যান করলেই সত্যতা দেখা যায়',
      'হোয়াটসঅ্যাপ বা ফেসবুকে শেয়ার',
    ],
  ),
  todayJobs(
    icon: Icons.notifications_active_outlined,
    title: 'আজকের কাজ',
    line: 'সময় মিললেই অ্যালার্ট',
    route: AppRoutes.jobAlerts,
    action: 'অ্যালার্ট চালু করুন',
    figureLabel: 'আজ আপনার কাছে',
    figureText: '৪টি নতুন কাজ',
    rows: [
      (title: 'দুই ঘরে রঙের কাজ', note: 'আগামীকাল, আপনার এলাকায়', taka: 2000),
      (title: 'ক্লাস ফাইভের গণিত', note: 'সপ্তাহে ৩ দিন', taka: 3000),
      (title: 'মেলার স্টলে সাহায্য', note: 'রবিবার', taka: 600),
    ],
    points: [
      'এলাকা, দক্ষতা আর সময় মিলিয়ে কাজ',
      'নতুন কাজ এলেই নোটিফিকেশন',
      'কত টাকা, আগেই দেখা যায়',
    ],
  ),
  courses(
    icon: Icons.school_outlined,
    title: 'কোর্স ও সার্টিফিকেট',
    line: 'শিখুন, প্রোফাইলে দেখান',
    route: AppRoutes.training,
    action: 'কোর্স দেখুন',
    figureLabel: 'সার্টিফিকেট',
    figureText: 'নিরাপদ বিদ্যুতের কাজ',
    rows: [
      (title: 'ছোট ছোট পাঠ', note: 'ফোনেই, নিজের সময়ে', taka: null),
      (title: 'শেষে পরীক্ষা', note: 'পাস করলে সার্টিফিকেট', taka: null),
      (
        title: 'প্রোফাইলে ব্যাজ',
        note: 'কাজ দেওয়ার সময় সবাই দেখেন',
        taka: null,
      ),
    ],
    points: [
      'বাংলায় সহজ পাঠ',
      'সার্টিফিকেট ওয়ার্ক কার্ডে যোগ হয়',
      'শেখা কাজের নতুন সুযোগ দেখা',
    ],
  );

  const GuestFeature({
    required this.icon,
    required this.title,
    required this.line,
    required this.route,
    required this.action,
    required this.figureLabel,
    required this.rows,
    required this.points,
    this.figureTaka,
    this.figureText,
  });

  final String action;
  final String figureLabel;
  final int? figureTaka;
  final String? figureText;
  final IconData icon;
  final String line;
  final List<String> points;

  /// Where the real one is, once signed up.
  final String route;
  final List<GuestFeatureRow> rows;
  final String title;
}

/// The four of them, two to a row.
class GuestFeatureGrid extends StatelessWidget {
  const GuestFeatureGrid({required this.onOpen, super.key});

  final ValueChanged<GuestFeature> onOpen;

  @override
  Widget build(BuildContext context) {
    final style = Theme.of(context).textTheme;
    Widget tile(GuestFeature feature) => Material(
      color: KColors.surface,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(KRadius.lg),
        side: const BorderSide(color: KColors.border),
      ),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        key: ValueKey('guest-feature-${feature.name}'),
        onTap: () => onOpen(feature),
        child: Padding(
          padding: const EdgeInsets.all(12),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Icon(feature.icon, color: KColors.primary, size: 26),
              const SizedBox(height: 6),
              KLocalizedText(feature.title, style: style.titleSmall),
              KLocalizedText(feature.line, style: style.bodySmall),
            ],
          ),
        ),
      ),
    );
    return LayoutBuilder(
      builder: (context, constraints) {
        final scale = MediaQuery.textScalerOf(context).scale(16) / 16;
        // One under the other when large text leaves no room for two.
        final columns = constraints.maxWidth / (150 * scale) < 2
            ? 1
            : constraints.maxWidth >= 600
            ? 4
            : 2;
        const features = GuestFeature.values;
        return Column(
          children: [
            for (var start = 0; start < features.length; start += columns)
              Padding(
                padding: EdgeInsets.only(top: start == 0 ? 0 : KSpacing.sm),
                child: IntrinsicHeight(
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      for (var i = start; i < start + columns; i++) ...[
                        if (i > start) const SizedBox(width: KSpacing.sm),
                        Expanded(child: tile(features[i])),
                      ],
                    ],
                  ),
                ),
              ),
          ],
        );
      },
    );
  }
}

/// One feature with sample contents. Pops `true` when the guest wants it.
class FeaturePreviewScreen extends StatelessWidget {
  const FeaturePreviewScreen({required this.feature, super.key});

  final GuestFeature feature;

  @override
  Widget build(BuildContext context) {
    final style = Theme.of(context).textTheme;
    const soft = Color(0xFFC9EADA);
    final taka = feature.figureTaka;
    return Scaffold(
      appBar: AppBar(title: KLocalizedText(feature.title)),
      bottomNavigationBar: SafeArea(
        child: Center(
          heightFactor: 1,
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 640),
            child: Padding(
              padding: const EdgeInsets.all(KSpacing.md),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  KPrimaryButton(
                    label: KaajLocalizations.text(context, feature.action),
                    onPressed: () => Navigator.pop(context, true),
                  ),
                  const SizedBox(height: KSpacing.sm),
                  const SignUpPrice(),
                ],
              ),
            ),
          ),
        ),
      ),
      body: SafeArea(
        child: Align(
          alignment: Alignment.topCenter,
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 640),
            child: ListView(
              padding: const EdgeInsets.all(KSpacing.md),
              children: [
                Align(
                  alignment: AlignmentDirectional.centerStart,
                  child: Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 10,
                      vertical: 5,
                    ),
                    decoration: BoxDecoration(
                      color: KColors.softSecondary,
                      borderRadius: BorderRadius.circular(KRadius.sm),
                    ),
                    child: KLocalizedText(
                      'এটা নমুনা, আসল তথ্য না',
                      style: style.labelMedium?.copyWith(
                        color: KColors.secondary,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ),
                ),
                const SizedBox(height: KSpacing.sm),
                Container(
                  padding: const EdgeInsets.all(18),
                  decoration: BoxDecoration(
                    color: KColors.primaryDark,
                    borderRadius: BorderRadius.circular(18),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      KLocalizedText(
                        feature.figureLabel,
                        style: style.bodyMedium?.copyWith(color: soft),
                      ),
                      KLocalizedText(
                        taka == null
                            ? feature.figureText!
                            : KFormat.money(context, Money(taka * 100)),
                        style: style.headlineMedium?.copyWith(
                          color: KColors.onPrimary,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: KSpacing.md),
                Card(
                  child: Column(
                    children: [
                      for (final (index, row) in feature.rows.indexed) ...[
                        if (index > 0) const Divider(height: 1),
                        ListTile(
                          title: KLocalizedText(row.title),
                          subtitle: KLocalizedText(row.note),
                          trailing: row.taka == null
                              ? null
                              : Text(
                                  KFormat.money(
                                    context,
                                    Money(row.taka! * 100),
                                  ),
                                  style: style.titleMedium?.copyWith(
                                    color: KColors.primary,
                                  ),
                                ),
                        ),
                      ],
                    ],
                  ),
                ),
                const SizedBox(height: KSpacing.lg),
                Semantics(
                  header: true,
                  child: KLocalizedText(
                    'এখানে যা পাবেন',
                    style: style.titleMedium,
                  ),
                ),
                for (final point in feature.points)
                  Padding(
                    padding: const EdgeInsets.only(top: 12),
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Icon(
                          Icons.check_circle_rounded,
                          color: KColors.primary,
                          size: 22,
                        ),
                        const SizedBox(width: KSpacing.sm),
                        Expanded(child: KLocalizedText(point)),
                      ],
                    ),
                  ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// The daily charge, wherever a guest is asked to sign up.
class SignUpPrice extends StatelessWidget {
  const SignUpPrice({super.key});

  @override
  Widget build(BuildContext context) => KLocalizedText(
    'সাইন আপ করলে দিনে ৳২.৭৮, যেকোনো সময় বন্ধ',
    textAlign: TextAlign.center,
    style: Theme.of(
      context,
    ).textTheme.bodySmall?.copyWith(color: KColors.textSecondary),
  );
}
