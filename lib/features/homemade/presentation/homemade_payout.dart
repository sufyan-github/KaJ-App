import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/errors/failure_copy.dart';
import '../../../core/formatting/kaaj_format.dart';
import '../../../core/formatting/money.dart';
import '../../../core/localization/kaaj_localizations.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/widgets/k_localized_text.dart';
import '../../../core/widgets/k_primary_button.dart';
import '../../../core/widgets/k_section_title.dart';
import '../../../core/widgets/k_text_field.dart';
import '../domain/homemade_models.dart';
import '../homemade_paths.dart';
import 'homemade_payment.dart';
import 'homemade_providers.dart';

/// What KAAJ holds for this seller and what it has sent.
class ShopMoney extends StatelessWidget {
  const ShopMoney({required this.shop, super.key});

  final HomemadeShop shop;

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      const SizedBox(height: KSpacing.lg),
      const KSectionTitle('আমার টাকা'),
      Text(
        '${KaajLocalizations.text(context, 'KAAJ-এর কাছে জমা')}: '
        '${KFormat.money(context, shop.held)}',
        key: const ValueKey('shop-held'),
      ),
      for (final item in shop.money)
        Card(
          margin: const EdgeInsets.only(top: KSpacing.sm),
          child: ListTile(
            title: Text(
              '${item.title} · ${KFormat.money(context, item.payment.amount)}',
            ),
            subtitle: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                KLocalizedText(
                  paymentStatusText(item.payment.status, isSelling: true),
                ),
                if (item.payment.sentReference case final reference?)
                  Text('TrxID $reference'),
              ],
            ),
            trailing: const Icon(Icons.chevron_right_rounded),
            onTap: () => context.push(HomemadePaths.order(item.orderId)),
          ),
        ),
    ],
  );
}

/// How much advance confirms an order, and where the money goes.
class PayoutSheet extends ConsumerStatefulWidget {
  const PayoutSheet({required this.payout, super.key});

  final HomemadePayout payout;

  @override
  ConsumerState<PayoutSheet> createState() => _PayoutSheetState();
}

class _PayoutSheetState extends ConsumerState<PayoutSheet> {
  final _form = GlobalKey<FormState>();
  late final _contact = TextEditingController(
    text: widget.payout.contactNumber,
  );
  late final _bkash = TextEditingController(text: widget.payout.bkashNumber);
  late final _bank = TextEditingController(text: widget.payout.bankDetails);
  late double _percent = widget.payout.advancePercent
      .clamp(0, widget.payout.mostPercent)
      .toDouble();
  bool _isSaving = false;

  @override
  void dispose() {
    _contact.dispose();
    _bkash.dispose();
    _bank.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    if (!_form.currentState!.validate()) return;
    setState(() => _isSaving = true);
    try {
      await ref
          .read(homemadeRepositoryProvider)
          .savePayout(
            HomemadePayout(
              advancePercent: _percent.round(),
              mostPercent: widget.payout.mostPercent,
              contactNumber: latinDigits(_contact.text.trim()),
              bkashNumber: latinDigits(_bkash.text.trim()),
              bankDetails: _bank.text.trim(),
            ),
          );
      ref.invalidate(homemadeShopProvider);
      if (mounted) Navigator.pop(context);
    } on Object catch (error) {
      if (!mounted) return;
      setState(() => _isSaving = false);
      showFailureSnack(context, error, 'সেভ হয়নি। আবার চেষ্টা করুন।');
    }
  }

  @override
  Widget build(BuildContext context) {
    final style = Theme.of(context).textTheme;
    final most = widget.payout.mostPercent;
    final percent = _percent.round();
    // An example the seller can picture: a price of 1,000 taka.
    final example = KFormat.money(context, Money(percent * 1000));
    return SafeArea(
      child: SingleChildScrollView(
        padding: EdgeInsets.fromLTRB(
          KSpacing.lg,
          0,
          KSpacing.lg,
          KSpacing.md + MediaQuery.viewInsetsOf(context).bottom,
        ),
        child: Form(
          key: _form,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            mainAxisSize: MainAxisSize.min,
            children: [
              KLocalizedText('পেমেন্ট সেটিং', style: style.titleLarge),
              const SizedBox(height: KSpacing.sm),
              SwitchListTile(
                key: const ValueKey('take-advance'),
                contentPadding: EdgeInsets.zero,
                title: const KLocalizedText('অর্ডার কনফার্মে অগ্রিম নেব'),
                subtitle: const KLocalizedText(
                  'না নিলে পুরো দাম পণ্য দেওয়ার সময়',
                ),
                value: percent > 0,
                onChanged: (value) =>
                    setState(() => _percent = value ? most.toDouble() : 0),
              ),
              if (percent > 0) ...[
                Text(
                  KaajLocalizations.isEnglish(context)
                      ? '${KFormat.count(context, percent)}%: $example on a price of ৳1,000'
                      : '${KFormat.count(context, percent)}%: ৳১,০০০ দামে $example',
                  key: const ValueKey('advance-example'),
                ),
                if (most > 1)
                  Slider(
                    value: _percent,
                    min: 1,
                    max: most.toDouble(),
                    divisions: most - 1,
                    label: '${KFormat.count(context, percent)}%',
                    onChanged: (value) => setState(() => _percent = value),
                  ),
              ],
              const Divider(),
              const KSectionTitle('টাকা কোথায় পাবেন?'),
              const SizedBox(height: KSpacing.sm),
              KTextField(
                key: const ValueKey('payout-bkash'),
                label: 'আপনার বিকাশ নম্বর',
                controller: _bkash,
                keyboardType: TextInputType.phone,
                validator: (value) =>
                    percent > 0 &&
                        (value ?? '').trim().isEmpty &&
                        _bank.text.trim().isEmpty
                    ? 'বিকাশ নম্বর বা ব্যাংক হিসাব, একটা দিন।'
                    : mobileProblem(value, isOptional: true),
              ),
              const SizedBox(height: KSpacing.sm),
              KTextField(
                key: const ValueKey('payout-bank'),
                label: 'ব্যাংক হিসাব (ঐচ্ছিক)',
                controller: _bank,
                minLines: 1,
                maxLines: 3,
                helperText: 'ব্যাংক, শাখা, নাম আর হিসাব নম্বর',
                validator: (value) => (value ?? '').length > 300
                    ? '৩০০ অক্ষরের মধ্যে লিখুন।'
                    : null,
              ),
              const SizedBox(height: KSpacing.sm),
              KTextField(
                key: const ValueKey('payout-contact'),
                label: 'যোগাযোগের নম্বর (ঐচ্ছিক)',
                controller: _contact,
                keyboardType: TextInputType.phone,
                validator: (value) => mobileProblem(value, isOptional: true),
              ),
              const SizedBox(height: KSpacing.sm),
              KLocalizedText(
                'পণ্য তৈরি হলে শুধু ওই অর্ডারের ক্রেতা বিকাশ নম্বরটা দেখবেন। বাকিগুলো শুধু KAAJ দেখে।',
                style: style.bodySmall,
              ),
              const SizedBox(height: KSpacing.md),
              KPrimaryButton(
                label: 'সেভ করুন',
                isLoading: _isSaving,
                onPressed: _save,
              ),
            ],
          ),
        ),
      ),
    );
  }
}
