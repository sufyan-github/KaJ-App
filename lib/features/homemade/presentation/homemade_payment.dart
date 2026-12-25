import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../../core/formatting/kaaj_format.dart';
import '../../../core/formatting/money.dart';
import '../../../core/localization/kaaj_localizations.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/widgets/k_localized_text.dart';
import '../../../core/widgets/k_primary_button.dart';
import '../../../core/widgets/k_text_field.dart';
import '../domain/homemade_models.dart';

/// A Bangladeshi mobile number, also when typed with Bangla digits.
String latinDigits(String value) => value.replaceAllMapped(
  RegExp(r'[\u09E6-\u09EF]'),
  (match) => '${match[0]!.codeUnitAt(0) - 0x09E6}',
);

String? mobileProblem(String? value, {bool isOptional = false}) {
  final typed = latinDigits((value ?? '').trim());
  if (typed.isEmpty && isOptional) return null;
  return RegExp(r'^01[3-9]\d{8}$').hasMatch(typed)
      ? null
      : '১১ সংখ্যার মোবাইল নম্বর দিন।';
}

/// The price in parts: now, the cost of sending it on, and the rest.
class AdvanceBreakdown extends StatelessWidget {
  const AdvanceBreakdown({required this.order, super.key});

  final HomemadeOrder order;

  @override
  Widget build(BuildContext context) {
    final advance = order.advance!;
    final style = Theme.of(context).textTheme;
    Widget line(String label, Money money, {bool isMain = false}) => Padding(
      padding: const EdgeInsets.symmetric(vertical: 5),
      child: Row(
        children: [
          Expanded(child: KLocalizedText(label)),
          Text(
            KFormat.money(context, money),
            style: style.titleSmall?.copyWith(
              color: isMain ? KColors.primary : null,
              fontWeight: FontWeight.w700,
            ),
          ),
        ],
      ),
    );
    return Column(
      key: const ValueKey('advance-breakdown'),
      children: [
        line('অগ্রিম', advance.amount, isMain: true),
        if (!order.isSelling && advance.fee.poisha > 0)
          line('টাকা পাঠানোর খরচ', advance.fee),
        line('পণ্য পেয়ে বাকি', order.rest),
      ],
    );
  }
}

/// Everything about money on an order that has an advance.
class PaymentSection extends StatelessWidget {
  const PaymentSection({
    required this.order,
    required this.isBusy,
    required this.onPay,
    super.key,
  });

  final HomemadeOrder order;
  final bool isBusy;
  final void Function(
    HomemadePaymentKind kind,
    String trxId,
    String senderNumber,
  )
  onPay;

  @override
  Widget build(BuildContext context) {
    final can = order.actions.contains;
    final advance = order.paymentOf(HomemadePaymentKind.advance);
    final rest = order.paymentOf(HomemadePaymentKind.rest);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (order.isSelling)
          _SellerNote(order: order, advance: advance)
        else if (can(HomemadeAction.payAdvance)) ...[
          const _Note(
            icon: Icons.verified_user_outlined,
            title: 'অগ্রিম KAAJ-এর কাছে থাকবে',
            text:
                'পণ্য হাতে পেলে বিক্রেতা পাবেন। বিক্রেতা না দিলে আপনি ফেরত পাবেন।',
          ),
          PayForm(
            key: const ValueKey('pay-advance'),
            payTo: order.payTo!,
            amount: Money(
              order.advance!.amount.poisha + order.advance!.fee.poisha,
            ),
            earlier: advance,
            isBusy: isBusy,
            onSend: (trxId, sender) =>
                onPay(HomemadePaymentKind.advance, trxId, sender),
          ),
          const _Rules(),
        ] else if (order.status == HomemadeOrderStatus.agreed)
          const _Note(
            icon: Icons.pause_circle_outline,
            title: 'KAAJ এখন অগ্রিম নিচ্ছে না',
            text:
                'এই অর্ডার বাতিল করে নতুন করে অর্ডার দিন, দাম পণ্য পেয়ে দেবেন।',
          ),
        if (!order.isSelling && order.status == HomemadeOrderStatus.ready)
          _RestCard(order: order, isBusy: isBusy, onPay: onPay),
        for (final payment in [?advance, ?rest])
          if (payment.status != HomemadePaymentStatus.rejected &&
              !(payment.status == HomemadePaymentStatus.submitted &&
                  !order.isSelling))
            _PaymentTile(payment: payment, isSelling: order.isSelling),
      ],
    );
  }
}

class _Note extends StatelessWidget {
  const _Note({required this.icon, required this.title, required this.text});

  final IconData icon;
  final String text;
  final String title;

  @override
  Widget build(BuildContext context) => Card(
    color: KColors.surfaceAlt,
    margin: const EdgeInsets.only(top: KSpacing.sm),
    child: ListTile(
      leading: Icon(icon, color: KColors.primary),
      title: KLocalizedText(title),
      subtitle: KLocalizedText(text),
    ),
  );
}

class _SellerNote extends StatelessWidget {
  const _SellerNote({required this.order, required this.advance});

  final HomemadePayment? advance;
  final HomemadeOrder order;

  @override
  Widget build(BuildContext context) => switch (order.status) {
    HomemadeOrderStatus.agreed => _Note(
      icon: Icons.hourglass_top_rounded,
      title: advance?.status == HomemadePaymentStatus.submitted
          ? 'ক্রেতা অগ্রিম পাঠিয়েছেন, KAAJ মিলিয়ে দেখছে'
          : 'ক্রেতার অগ্রিমের অপেক্ষায়',
      text: 'নিশ্চিত হলে জানাব। তার আগে বানানো শুরু করবেন না।',
    ),
    HomemadeOrderStatus.confirmed => const _Note(
      icon: Icons.verified_outlined,
      title: 'অর্ডার কনফার্ম! অগ্রিম KAAJ পেয়েছে।',
      text: 'এবার বানানো শুরু করুন। ক্রেতা পণ্য পেলে অগ্রিম আপনাকে পাঠাব।',
    ),
    _ => const SizedBox.shrink(),
  };
}

/// KAAJ's own bKash number to send to, and the proof of having sent it.
class PayForm extends StatefulWidget {
  const PayForm({
    required this.payTo,
    required this.amount,
    required this.earlier,
    required this.isBusy,
    required this.onSend,
    super.key,
  });

  final Money amount;

  /// What the buyer gave before: still being checked, or not found.
  final HomemadePayment? earlier;
  final bool isBusy;
  final void Function(String trxId, String senderNumber) onSend;
  final ({String bkashNumber, String reference}) payTo;

  @override
  State<PayForm> createState() => _PayFormState();
}

class _PayFormState extends State<PayForm> {
  final _form = GlobalKey<FormState>();
  late final _trxId = TextEditingController(text: widget.earlier?.trxId);
  late final _sender = TextEditingController(
    text: widget.earlier?.senderNumber,
  );
  bool _isCorrecting = false;

  @override
  void didUpdateWidget(PayForm old) {
    super.didUpdateWidget(old);
    // Sent: back to "being checked".
    if (old.earlier?.trxId != widget.earlier?.trxId) _isCorrecting = false;
  }

  @override
  void dispose() {
    _trxId.dispose();
    _sender.dispose();
    super.dispose();
  }

  void _send() {
    if (!_form.currentState!.validate()) return;
    widget.onSend(
      latinDigits(_trxId.text.trim()).toUpperCase(),
      latinDigits(_sender.text.trim()),
    );
  }

  @override
  Widget build(BuildContext context) {
    final style = Theme.of(context).textTheme;
    final earlier = widget.earlier;
    if (earlier?.status == HomemadePaymentStatus.submitted && !_isCorrecting) {
      return Card(
        key: const ValueKey('payment-checking'),
        color: KColors.softSecondary,
        margin: const EdgeInsets.only(top: KSpacing.sm),
        child: ListTile(
          leading: const Icon(Icons.hourglass_top_rounded),
          title: const KLocalizedText('পেমেন্ট মিলিয়ে দেখছি'),
          subtitle: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('TrxID ${earlier!.trxId}'),
              const KLocalizedText('মিললেই নোটিফিকেশন পাবেন।'),
              TextButton(
                style: TextButton.styleFrom(padding: EdgeInsets.zero),
                onPressed: () => setState(() => _isCorrecting = true),
                child: const KLocalizedText('TrxID ভুল দিয়েছি, ঠিক করব'),
              ),
            ],
          ),
        ),
      );
    }
    return Card(
      margin: const EdgeInsets.only(top: KSpacing.sm),
      child: Padding(
        padding: const EdgeInsets.all(KSpacing.md),
        child: Form(
          key: _form,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              if (earlier?.status == HomemadePaymentStatus.rejected) ...[
                KLocalizedText(
                  'আগের পেমেন্টটা মেলেনি। TrxID দেখে আবার দিন।',
                  style: style.bodyMedium?.copyWith(color: KColors.danger),
                ),
                if (earlier?.rejectReason case final reason?) Text(reason),
                const SizedBox(height: KSpacing.sm),
              ],
              KLocalizedText(
                'KAAJ পেমেন্ট নম্বর (বিকাশ)',
                style: style.bodySmall,
              ),
              Row(
                children: [
                  Expanded(
                    child: SelectableText(
                      widget.payTo.bkashNumber,
                      style: style.headlineSmall?.copyWith(
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ),
                  TextButton.icon(
                    key: const ValueKey('copy-number'),
                    onPressed: () async {
                      final messenger = ScaffoldMessenger.of(context);
                      await Clipboard.setData(
                        ClipboardData(text: widget.payTo.bkashNumber),
                      );
                      messenger
                        ..hideCurrentSnackBar()
                        ..showSnackBar(
                          const SnackBar(content: KLocalizedText('কপি হয়েছে')),
                        );
                    },
                    icon: const Icon(Icons.copy_rounded, size: 18),
                    label: const KLocalizedText('কপি'),
                  ),
                ],
              ),
              Text(
                '${KaajLocalizations.text(context, 'রেফারেন্স')}: '
                '${widget.payTo.reference}',
              ),
              const SizedBox(height: 6),
              Text(
                KaajLocalizations.isEnglish(context)
                    ? 'Send ${KFormat.money(context, widget.amount)} with bKash'
                    : 'বিকাশে ${KFormat.money(context, widget.amount)} পাঠান',
                style: style.titleMedium?.copyWith(color: KColors.primary),
              ),
              const SizedBox(height: KSpacing.md),
              KTextField(
                key: const ValueKey('trx-id'),
                label: 'ট্রানজেকশন আইডি (TrxID)',
                controller: _trxId,
                helperText: 'বিকাশের SMS বা অ্যাপে পাবেন।',
                validator: (value) =>
                    RegExp(
                      r'^[A-Za-z0-9]{8,14}$',
                    ).hasMatch(latinDigits((value ?? '').trim()))
                    ? null
                    : 'SMS থেকে পুরো TrxID দিন।',
              ),
              const SizedBox(height: KSpacing.sm),
              KTextField(
                key: const ValueKey('sender-number'),
                label: 'যে বিকাশ নম্বর থেকে পাঠিয়েছেন',
                controller: _sender,
                keyboardType: TextInputType.phone,
                helperText: 'ফেরত দিতে হলে এই নম্বরেই যাবে। বিক্রেতা দেখেন না।',
                validator: mobileProblem,
              ),
              const SizedBox(height: KSpacing.md),
              KPrimaryButton(
                label: 'জমা দিন',
                isLoading: widget.isBusy,
                onPressed: _send,
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Who gets the advance if the order ends early, said before paying.
class _Rules extends StatelessWidget {
  const _Rules();

  static const _rules = [
    ('বিক্রেতা বাতিল করলে', 'পুরো অগ্রিম ফেরত'),
    ('বিক্রেতা সময়ে না দিলে', 'বাতিল করলে পুরো অগ্রিম ফেরত'),
    ('বানানো শুরুর আগে আপনি বাতিল করলে', 'পুরো অগ্রিম ফেরত'),
    ('বানানো শুরুর পর আপনি বাতিল করলে', 'অগ্রিম বিক্রেতা পাবেন'),
  ];

  @override
  Widget build(BuildContext context) => Card(
    clipBehavior: Clip.antiAlias,
    margin: const EdgeInsets.only(top: KSpacing.sm),
    child: ExpansionTile(
      key: const ValueKey('refund-rules'),
      leading: const Icon(Icons.info_outline_rounded),
      title: const KLocalizedText('অর্ডার বাতিল হলে টাকার কী হবে?'),
      children: [
        for (final (event, result) in _rules)
          ListTile(
            dense: true,
            title: KLocalizedText(event),
            subtitle: KLocalizedText(result),
          ),
        const ListTile(
          dense: true,
          title: KLocalizedText('মত না মিললে'),
          subtitle: KLocalizedText('KAAJ টিম দুই পক্ষের কথা শুনে ঠিক করবে'),
        ),
      ],
    ),
  );
}

/// How the rest can be paid: cash, to the seller's bKash, or through KAAJ.
class _RestCard extends StatefulWidget {
  const _RestCard({
    required this.order,
    required this.isBusy,
    required this.onPay,
  });

  final bool isBusy;
  final void Function(
    HomemadePaymentKind kind,
    String trxId,
    String senderNumber,
  )
  onPay;
  final HomemadeOrder order;

  @override
  State<_RestCard> createState() => _RestCardState();
}

class _RestCardState extends State<_RestCard> {
  late bool _isThroughKaaj =
      widget.order.paymentOf(HomemadePaymentKind.rest) != null;

  @override
  Widget build(BuildContext context) {
    final order = widget.order;
    final style = Theme.of(context).textTheme;
    final rest = order.paymentOf(HomemadePaymentKind.rest);
    final isPaid =
        rest != null &&
        rest.status != HomemadePaymentStatus.submitted &&
        rest.status != HomemadePaymentStatus.rejected;
    if (isPaid) return const SizedBox.shrink();
    final canPay =
        order.actions.contains(HomemadeAction.payRest) && order.payTo != null;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Card(
          key: const ValueKey('rest-card'),
          margin: const EdgeInsets.only(top: KSpacing.sm),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 14, 16, 0),
                child: Text(
                  '${KaajLocalizations.text(context, 'বাকি দাম')} '
                  '${KFormat.money(context, order.rest)}',
                  style: style.titleMedium,
                ),
              ),
              const ListTile(
                leading: Icon(Icons.payments_outlined),
                title: KLocalizedText('হাতে নগদ'),
                subtitle: KLocalizedText('পণ্য নেওয়ার সময়'),
              ),
              if (order.sellerBkash case final number?)
                ListTile(
                  leading: const Icon(Icons.phone_android_rounded),
                  title: const KLocalizedText('বিক্রেতার বিকাশে'),
                  subtitle: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      SelectableText(number),
                      const KLocalizedText(
                        'পণ্য হাতে পেয়ে, সামনে দাঁড়িয়ে দিন',
                      ),
                    ],
                  ),
                ),
              if (canPay)
                ListTile(
                  key: const ValueKey('rest-through-kaaj'),
                  leading: const Icon(Icons.verified_user_outlined),
                  title: const KLocalizedText('KAAJ-এর মাধ্যমে'),
                  subtitle: const KLocalizedText('KAAJ পৌঁছে দেবে বিক্রেতাকে'),
                  trailing: Icon(
                    _isThroughKaaj
                        ? Icons.expand_less_rounded
                        : Icons.expand_more_rounded,
                  ),
                  onTap: () => setState(() => _isThroughKaaj = !_isThroughKaaj),
                ),
            ],
          ),
        ),
        if (canPay && _isThroughKaaj)
          PayForm(
            key: const ValueKey('pay-rest'),
            payTo: order.payTo!,
            amount: order.rest,
            earlier: rest,
            isBusy: widget.isBusy,
            onSend: (trxId, sender) =>
                widget.onPay(HomemadePaymentKind.rest, trxId, sender),
          ),
      ],
    );
  }
}

String paymentStatusText(
  HomemadePaymentStatus status, {
  required bool isSelling,
}) => switch (status) {
  HomemadePaymentStatus.submitted => 'KAAJ মিলিয়ে দেখছে',
  HomemadePaymentStatus.verified => 'KAAJ-এর কাছে জমা আছে',
  HomemadePaymentStatus.rejected => 'মেলেনি',
  HomemadePaymentStatus.payoutDue =>
    isSelling ? 'আপনাকে পাঠানো হবে' : 'বিক্রেতাকে পাঠানো হবে',
  HomemadePaymentStatus.paidOut =>
    isSelling ? 'আপনাকে পাঠানো হয়েছে' : 'বিক্রেতা পেয়েছেন',
  HomemadePaymentStatus.refundDue =>
    isSelling ? 'ক্রেতা ফেরত পাবেন' : 'আপনি ফেরত পাবেন',
  HomemadePaymentStatus.refunded =>
    isSelling ? 'ক্রেতা ফেরত পেয়েছেন' : 'আপনাকে ফেরত দেওয়া হয়েছে',
};

class _PaymentTile extends StatelessWidget {
  const _PaymentTile({required this.payment, required this.isSelling});

  final bool isSelling;
  final HomemadePayment payment;

  @override
  Widget build(BuildContext context) => Card(
    margin: const EdgeInsets.only(top: KSpacing.sm),
    child: ListTile(
      key: ValueKey('payment-${payment.id}'),
      leading: const Icon(
        Icons.account_balance_wallet_outlined,
        color: KColors.primary,
      ),
      title: Text(
        '${KaajLocalizations.text(context, payment.kind == HomemadePaymentKind.advance ? 'অগ্রিম' : 'বাকি দাম')} '
        '${KFormat.money(context, payment.amount)}',
      ),
      subtitle: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          KLocalizedText(
            paymentStatusText(payment.status, isSelling: isSelling),
          ),
          if (payment.sentReference case final reference?)
            SelectableText('TrxID $reference'),
        ],
      ),
    ),
  );
}
