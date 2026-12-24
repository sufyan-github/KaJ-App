import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/errors/error_mapper.dart';
import '../../../core/errors/failure.dart';
import '../../../core/formatting/kaaj_format.dart';
import '../../../core/localization/kaaj_localizations.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/widgets/k_error_message.dart';
import '../../../core/widgets/k_localized_text.dart';
import '../../../core/widgets/k_primary_button.dart';
import '../../../l10n/generated/app_localizations.dart';
import '../domain/billing_models.dart';
import 'billing_providers.dart';
import 'charge_facts.dart';
import 'stop_charge.dart';

/// [ChargeNoticeCard] for home. Loads the subscription quietly: nothing shows
/// while it loads or when it fails.
class HomeChargeNotice extends ConsumerStatefulWidget {
  const HomeChargeNotice({super.key});

  @override
  ConsumerState<HomeChargeNotice> createState() => _HomeChargeNoticeState();
}

class _HomeChargeNoticeState extends ConsumerState<HomeChargeNotice> {
  late final AppLifecycleListener _lifecycle;

  @override
  void initState() {
    super.initState();
    // The phone may have kept the app in memory during the days away.
    _lifecycle = AppLifecycleListener(
      onResume: () => ref.invalidate(subscriptionOverviewProvider),
    );
  }

  @override
  void dispose() {
    _lifecycle.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final overview = ref.watch(subscriptionOverviewProvider).valueOrNull;
    return overview == null
        ? const SizedBox.shrink()
        : ChargeNoticeCard(overview: overview);
  }
}

/// Says that the daily charge went on while the app was not opened, with the
/// price and both ways out; or that KAAJ stopped it. Nothing otherwise.
class ChargeNoticeCard extends ConsumerStatefulWidget {
  const ChargeNoticeCard({required this.overview, super.key});

  final SubscriptionOverview overview;

  @override
  ConsumerState<ChargeNoticeCard> createState() => _ChargeNoticeCardState();
}

class _ChargeNoticeCardState extends ConsumerState<ChargeNoticeCard> {
  bool _busy = false;

  Future<void> _seen() async {
    setState(() => _busy = true);
    try {
      await ref.read(billingRepositoryProvider).chargeNoticeSeen();
      ref.invalidate(subscriptionOverviewProvider);
    } on Object catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.of(context)
        ..hideCurrentSnackBar()
        ..showSnackBar(
          SnackBar(
            content: Text(
              localizedFailureMessage(
                AppLocalizations.of(context),
                error is Failure ? error : ErrorMapper.from(error),
              ),
            ),
          ),
        );
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _stop() async {
    setState(() => _busy = true);
    await stopDailyCharge(
      context,
      fallback: widget.overview.cancelInstructions,
      onAnswer: () {
        if (mounted) setState(() => _busy = false);
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    final away = widget.overview.awayNotice;
    final stopped = widget.overview.autoStoppedDays;
    if (away == null && stopped == null) return const SizedBox.shrink();
    final theme = Theme.of(context).textTheme;
    String days(int count, String text) =>
        '${KFormat.count(context, count)} '
        '${KaajLocalizations.text(context, text)}';
    final color = away != null ? KColors.warning : KColors.success;
    final price =
        widget.overview.current?.plan.pricePoisha ??
        widget.overview.plans.firstOrNull?.pricePoisha ??
        dailyCharge;
    return Container(
      key: const ValueKey('charge-notice'),
      margin: const EdgeInsets.only(bottom: 12),
      padding: const EdgeInsets.all(KSpacing.md),
      decoration: BoxDecoration(
        color: KColors.surface,
        borderRadius: BorderRadius.circular(KRadius.md),
        border: Border.all(color: color),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(
            days(away?.daysAway ?? stopped!, 'দিন অ্যাপ খোলেননি'),
            style: theme.titleMedium,
          ),
          const SizedBox(height: KSpacing.sm),
          if (away != null) ...[
            _Line(
              icon: Icons.account_balance_wallet_outlined,
              color: color,
              child: Wrap(
                spacing: KSpacing.sm,
                crossAxisAlignment: WrapCrossAlignment.center,
                children: [
                  const KLocalizedText('চার্জ চালু আছে'),
                  Text(
                    KFormat.money(context, price) +
                        KaajLocalizations.text(context, '/দিন'),
                    style: theme.titleMedium?.copyWith(color: color),
                  ),
                ],
              ),
            ),
            _Line(
              icon: Icons.power_settings_new_rounded,
              color: KColors.textSecondary,
              child: Text(
                days(away.autoStopDays, 'দিন না খুললে নিজেই বন্ধ হবে'),
              ),
            ),
            const SizedBox(height: KSpacing.sm),
            KPrimaryButton(
              label: 'সাবস্ক্রিপশন অন রাখুন',
              onPressed: _busy ? null : _seen,
            ),
            const SizedBox(height: KSpacing.sm),
            OutlinedButton.icon(
              onPressed: _busy ? null : _stop,
              icon: const Icon(Icons.power_settings_new_rounded),
              label: const KLocalizedText('চার্জ বন্ধ করুন'),
            ),
          ] else ...[
            _Line(
              icon: Icons.check_circle_outline_rounded,
              color: color,
              child: const KLocalizedText('তাই চার্জ বন্ধ করে দিয়েছি'),
            ),
            const _Line(
              icon: Icons.account_balance_wallet_outlined,
              color: KColors.textSecondary,
              child: KLocalizedText('আর টাকা কাটবে না'),
            ),
            Align(
              alignment: AlignmentDirectional.centerEnd,
              child: TextButton(
                onPressed: _busy ? null : _seen,
                child: const KLocalizedText('ঠিক আছে'),
              ),
            ),
          ],
        ],
      ),
    );
  }
}

class _Line extends StatelessWidget {
  const _Line({required this.icon, required this.color, required this.child});

  final Widget child;
  final Color color;
  final IconData icon;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(vertical: KSpacing.xs),
    child: Row(
      children: [
        Icon(icon, size: 22, color: color),
        const SizedBox(width: KSpacing.sm),
        Expanded(child: child),
      ],
    ),
  );
}
