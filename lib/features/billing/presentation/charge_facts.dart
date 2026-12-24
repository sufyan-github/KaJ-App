import 'package:flutter/material.dart';

import '../../../core/formatting/kaaj_format.dart';
import '../../../core/formatting/money.dart';
import '../../../core/localization/kaaj_localizations.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/widgets/k_icon_facts.dart';

/// What the operator takes each day, VAT included. Shown before sign-up, when
/// no plan has been loaded from the API yet.
final dailyCharge = Money.parseOrZero('278');

/// The three things everyone must know before and after they subscribe.
const chargeFacts = <KIconFact>[
  (icon: Icons.event_repeat_rounded, label: 'রোজ কাটে'),
  (icon: Icons.verified_outlined, label: 'ভ্যাটসহ দাম'),
  (icon: Icons.power_settings_new_rounded, label: 'এক চাপে বন্ধ'),
];

/// `৳২.৭৮/দিন`, large, over [chargeFacts].
class DailyChargeSummary extends StatelessWidget {
  const DailyChargeSummary({super.key});

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.all(KSpacing.md),
    decoration: BoxDecoration(
      color: KColors.surface,
      border: Border.all(color: KColors.border),
      borderRadius: BorderRadius.circular(KRadius.lg),
    ),
    child: Column(
      children: [
        Text(
          KFormat.money(context, dailyCharge) +
              KaajLocalizations.text(context, '/দিন'),
          textAlign: TextAlign.center,
          style: Theme.of(context).textTheme.headlineMedium?.copyWith(
            color: KColors.primary,
            fontWeight: FontWeight.w700,
          ),
        ),
        const SizedBox(height: KSpacing.md),
        const KIconFacts(facts: chargeFacts),
      ],
    ),
  );
}
