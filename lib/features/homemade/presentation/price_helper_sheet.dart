import 'package:flutter/material.dart';

import '../../../core/formatting/kaaj_format.dart';
import '../../../core/localization/kaaj_localizations.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/widgets/k_localized_text.dart';
import '../../../core/widgets/k_primary_button.dart';
import '../../../core/widgets/k_text_field.dart';
import '../domain/homemade_models.dart';

/// Works out the least to ask for one piece, so nobody sells their hours
/// for nothing. Returns whole taka, or null.
Future<int?> showPriceHelper(BuildContext context) => showModalBottomSheet<int>(
  context: context,
  isScrollControlled: true,
  showDragHandle: true,
  constraints: const BoxConstraints(maxWidth: 560),
  builder: (_) => const _PriceHelper(),
);

class _PriceHelper extends StatefulWidget {
  const _PriceHelper();

  @override
  State<_PriceHelper> createState() => _PriceHelperState();
}

class _PriceHelperState extends State<_PriceHelper> {
  final _materials = TextEditingController();
  final _hours = TextEditingController();
  final _hourly = TextEditingController();
  final _other = TextEditingController();

  @override
  void dispose() {
    for (final controller in [_materials, _hours, _hourly, _other]) {
      controller.dispose();
    }
    super.dispose();
  }

  static num _number(TextEditingController controller) =>
      (num.tryParse(controller.text.trim()) ?? 0).clamp(0, 999999);

  @override
  Widget build(BuildContext context) {
    final style = Theme.of(context).textTheme;
    const soft = Color(0xFFC9EADA);
    final result = fairPrice(
      materialsTaka: _number(_materials).round(),
      hours: _number(_hours),
      hourlyTaka: _number(_hourly).round(),
      otherTaka: _number(_other).round(),
    );
    final taka = result.price.poisha ~/ 100;
    final earning = KFormat.money(context, result.earning);
    Widget field(String label, TextEditingController controller) => Padding(
      padding: const EdgeInsets.only(top: KSpacing.sm),
      child: KTextField(
        label: label,
        controller: controller,
        keyboardType: TextInputType.number,
        onChanged: (_) => setState(() {}),
      ),
    );
    return SafeArea(
      child: SingleChildScrollView(
        padding: EdgeInsets.fromLTRB(
          KSpacing.lg,
          0,
          KSpacing.lg,
          KSpacing.md + MediaQuery.viewInsetsOf(context).bottom,
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          mainAxisSize: MainAxisSize.min,
          children: [
            KLocalizedText('দাম কত রাখব?', style: style.titleLarge),
            KLocalizedText('একটা বানানোর হিসাব দিন।', style: style.bodySmall),
            field('কাপড়, সুতা, মসলা (টাকা)', _materials),
            field('কত ঘণ্টা লাগে', _hours),
            field('ঘণ্টায় কত টাকা চান', _hourly),
            field('প্যাকেট, যাতায়াত (টাকা)', _other),
            const SizedBox(height: KSpacing.md),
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
                    'কমপক্ষে রাখুন',
                    style: style.bodyMedium?.copyWith(color: soft),
                  ),
                  Text(
                    KFormat.money(context, result.price),
                    key: const ValueKey('fair-price'),
                    style: style.headlineMedium?.copyWith(
                      color: KColors.onPrimary,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  Text(
                    KaajLocalizations.isEnglish(context)
                        ? '$earning of it is yours'
                        : 'এর মধ্যে আপনার আয় $earning',
                    style: style.bodySmall?.copyWith(color: soft),
                  ),
                ],
              ),
            ),
            const SizedBox(height: KSpacing.sm),
            KLocalizedText(
              'হিসাবটা শুধু আপনি দেখছেন, ক্রেতা না।',
              textAlign: TextAlign.center,
              style: style.bodySmall,
            ),
            const SizedBox(height: KSpacing.sm),
            KPrimaryButton(
              label: 'এই দাম বসান',
              onPressed: taka < 1 || taka > 999999
                  ? null
                  : () => Navigator.pop(context, taka),
            ),
          ],
        ),
      ),
    );
  }
}
