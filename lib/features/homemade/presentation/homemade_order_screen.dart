import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/errors/error_mapper.dart';
import '../../../core/errors/failure_copy.dart';
import '../../../core/formatting/kaaj_format.dart';
import '../../../core/formatting/money.dart';
import '../../../core/localization/kaaj_localizations.dart';
import '../../../core/routing/app_router.dart';
import '../../../core/routing/route_arguments.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/widgets/k_error_state.dart';
import '../../../core/widgets/k_localized_text.dart';
import '../../../core/widgets/k_network_image.dart';
import '../../../core/widgets/k_primary_button.dart';
import '../../../core/widgets/k_text_field.dart';
import '../../diary/presentation/diary_providers.dart';
import '../data/homemade_repository.dart';
import '../domain/homemade_models.dart';
import '../homemade_paths.dart';
import 'homemade_orders_screen.dart';
import 'homemade_payment.dart';
import 'homemade_providers.dart';
import 'homemade_widgets.dart';

/// One order for either side: where it stands, what was asked, the price,
/// and the next thing this person can do.
class HomemadeOrderScreen extends ConsumerStatefulWidget {
  const HomemadeOrderScreen({required this.orderId, super.key});

  final String orderId;

  @override
  ConsumerState<HomemadeOrderScreen> createState() =>
      _HomemadeOrderScreenState();
}

class _HomemadeOrderScreenState extends ConsumerState<HomemadeOrderScreen> {
  bool _isBusy = false;

  void _reload() {
    ref
      ..invalidate(homemadeOrderProvider(widget.orderId))
      ..invalidate(homemadeOrdersProvider)
      ..invalidate(homemadeShopProvider)
      ..invalidate(homemadeProductProvider);
  }

  Future<void> _run(
    Future<HomemadeOrder> Function(HomemadeRepository repository) step, {
    String? done,
  }) async {
    if (_isBusy) return;
    setState(() => _isBusy = true);
    try {
      final order = await step(ref.read(homemadeRepositoryProvider));
      // What was made is in the diary now.
      if (order.status == HomemadeOrderStatus.received) {
        ref.invalidate(diaryMonthProvider);
      }
      if (mounted && done != null) {
        ScaffoldMessenger.of(context)
          ..hideCurrentSnackBar()
          ..showSnackBar(SnackBar(content: KLocalizedText(done)));
      }
    } on Object catch (error) {
      if (mounted) {
        showFailureSnack(context, error, 'হয়নি। আবার চেষ্টা করুন।');
      }
    } finally {
      // Also after a refusal: the other side may have moved it on.
      if (mounted) {
        _reload();
        setState(() => _isBusy = false);
      }
    }
  }

  Future<void> _offer(HomemadeOrder order) async {
    final offer = await showModalBottomSheet<HomemadeOffer>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      constraints: const BoxConstraints(maxWidth: 560),
      builder: (_) => _OfferSheet(order: order),
    );
    if (offer == null) return;
    await _run(
      (repository) => repository.offer(
        order.id,
        total: offer.total,
        readyBy: offer.readyBy,
        note: offer.note ?? '',
      ),
      done: 'ক্রেতাকে জানানো হয়েছে।',
    );
  }

  Future<void> _close(HomemadeOrder order, {required bool decline}) async {
    final reason = await askReason(
      context,
      title: decline ? 'এই অর্ডার নেবেন না?' : 'অর্ডার বাতিল করবেন?',
      message: decline
          ? 'ক্রেতা অন্য কারও কাছ থেকে নিতে পারবেন। কারণ বললে তাঁর সুবিধা হয়।'
          : switch (order.advanceIfCancelled) {
              'SELLER' =>
                'বানানো শুরু হয়ে গেছে, তাই বাতিল করলে অগ্রিম বিক্রেতা পাবেন।',
              'BUYER' when order.isSelling =>
                'বাতিল করলে ক্রেতা পুরো অগ্রিম ফেরত পাবেন।',
              'BUYER' =>
                'বাতিল করলে পুরো অগ্রিম ফেরত পাবেন, যে বিকাশ নম্বর থেকে দিয়েছিলেন সেখানে।',
              _ =>
                'বাতিল করলে আর ফেরানো যাবে না। কারণ বললে অপর পক্ষের সুবিধা হয়।',
            },
      confirm: decline ? 'এবার না' : 'বাতিল করুন',
    );
    if (reason == null) return;
    await _run(
      (repository) => decline
          ? repository.decline(order.id, reason)
          : repository.cancel(order.id, reason),
    );
  }

  Future<void> _problem(HomemadeOrder order) async {
    final note = await askReason(
      context,
      title: 'কী সমস্যা হয়েছে?',
      message:
          'বিক্রেতাকে জানাব, আর অর্ডারটা নিজে থেকে শেষ হবে না। না মিটলে KAAJ টিম দেখবে।',
      confirm: 'জানান',
      isRequired: true,
    );
    if (note == null) return;
    await _run((repository) => repository.problem(order.id, note));
  }

  Future<void> _received(HomemadeOrder order) async {
    final sure = await showDialog<bool>(
      context: context,
      builder: (dialog) => AlertDialog(
        title: const KLocalizedText('পণ্য হাতে পেয়েছেন?'),
        content: KLocalizedText(
          order.advance == null
              ? 'পরিমাণ আর মান মিলিয়ে, টাকা দিয়ে তারপর হ্যাঁ চাপুন। এরপর অর্ডারটা শেষ হয়ে যাবে।'
              : 'পরিমাণ আর মান মিলিয়ে, বাকি টাকা দিয়ে তারপর হ্যাঁ চাপুন। চাপলে অগ্রিম বিক্রেতার কাছে যাবে।',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialog, false),
            child: const KLocalizedText('এখনো না'),
          ),
          FilledButton(
            key: const ValueKey('received-confirm'),
            style: FilledButton.styleFrom(minimumSize: const Size(0, 44)),
            onPressed: () => Navigator.pop(dialog, true),
            child: const KLocalizedText('হ্যাঁ, পেয়েছি'),
          ),
        ],
      ),
    );
    if (sure ?? false) {
      await _run((repository) => repository.received(order.id));
    }
  }

  @override
  Widget build(BuildContext context) {
    final loaded = ref.watch(homemadeOrderProvider(widget.orderId));
    final order = loaded.valueOrNull;
    return Scaffold(
      appBar: AppBar(
        title: order == null
            ? const KLocalizedText('অর্ডার')
            : Text(
                '${KaajLocalizations.text(context, 'অর্ডার')} '
                '${KFormat.plain(context, order.number)}',
              ),
        actions: [
          if (order != null)
            IconButton(
              tooltip: KaajLocalizations.text(context, 'সমস্যা জানান'),
              onPressed: () =>
                  context.push(AppRoutes.report('HOMEMADE_ORDER', order.id)),
              icon: const Icon(Icons.flag_outlined),
            ),
        ],
      ),
      bottomNavigationBar: order == null ? null : _buttons(order),
      body: loaded.when(
        skipLoadingOnRefresh: true,
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (error, _) => HomemadePage(
          children: [
            KErrorState(
              failure: ErrorMapper.from(error),
              retryLabel: 'আবার চেষ্টা করুন',
              onRetry: _reload,
            ),
          ],
        ),
        data: (order) => HomemadePage(
          onRefresh: () async {
            _reload();
            await ref
                .read(homemadeOrderProvider(widget.orderId).future)
                .then<void>((_) {}, onError: (_) {});
          },
          children: _body(order),
        ),
      ),
    );
  }

  List<Widget> _body(HomemadeOrder order) {
    final style = Theme.of(context).textTheme;
    final language = Localizations.localeOf(context).languageCode;
    return [
      Card(
        clipBehavior: Clip.antiAlias,
        child: Column(
          children: [
            ListTile(
              leading: HomemadePicture(
                url: order.photoUrl,
                icon: order.icon,
                width: 56,
                height: 56,
                radius: 12,
              ),
              title: Text(order.title),
              subtitle: Text(
                '${quantityText(context, order.quantity, order.unit)} · '
                '${order.area.nameFor(language)}',
              ),
              onTap: () => context.push(HomemadePaths.product(order.productId)),
            ),
            if (order.status.isClosed)
              ListTile(
                key: const ValueKey('order-closed'),
                title: KLocalizedText(orderStatusText(order)),
                subtitle: order.closeReason == null
                    ? null
                    : Text(order.closeReason!),
              )
            else
              Padding(
                padding: const EdgeInsets.fromLTRB(8, 4, 8, 14),
                child: _Steps(status: order.status),
              ),
          ],
        ),
      ),
      if (!order.status.isClosed) ...[
        const SizedBox(height: KSpacing.sm),
        KLocalizedText(
          orderStatusText(order),
          textAlign: TextAlign.center,
          style: style.titleMedium?.copyWith(color: KColors.primary),
        ),
      ],
      if (order.offer case final offer?) ...[
        const SizedBox(height: KSpacing.md),
        Container(
          key: const ValueKey('order-offer'),
          padding: const EdgeInsets.all(KSpacing.md),
          decoration: BoxDecoration(
            color: KColors.surface,
            borderRadius: BorderRadius.circular(KRadius.lg),
            border: Border.all(color: KColors.primary, width: 1.5),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              KLocalizedText('মোট দাম', style: style.bodySmall),
              Text(
                KFormat.money(context, offer.total),
                style: style.headlineMedium?.copyWith(
                  fontWeight: FontWeight.w700,
                ),
              ),
              Text(
                KaajLocalizations.isEnglish(context)
                    ? 'Ready by ${KFormat.weekdayAndDay(context, offer.readyBy)}'
                    : '${KFormat.weekdayAndDay(context, offer.readyBy)}-এর মধ্যে তৈরি',
              ),
              if (offer.note case final note?) ...[
                const SizedBox(height: 6),
                Text('"$note"'),
              ],
              const SizedBox(height: 6),
              if (order.advance != null) ...[
                const Divider(),
                AdvanceBreakdown(order: order),
              ] else
                KLocalizedText(
                  'টাকা সরাসরি বিক্রেতাকে, পণ্য হাতে পেয়ে।',
                  style: style.bodySmall,
                ),
            ],
          ),
        ),
      ],
      if (order.advance != null && order.status != HomemadeOrderStatus.offered)
        PaymentSection(
          order: order,
          isBusy: _isBusy,
          onPay: (kind, trxId, sender) => _run(
            (repository) => repository.pay(
              order.id,
              kind,
              trxId: trxId,
              senderNumber: sender,
            ),
            done: 'পেয়েছি। মিলিয়ে দেখে জানাব।',
          ),
        ),
      if (order.closesAt case final closesAt?) ...[
        const SizedBox(height: KSpacing.sm),
        Text(
          KaajLocalizations.isEnglish(context)
              ? 'Without an answer the order closes on ${KFormat.weekdayAndDay(context, closesAt)}.'
              : 'কিছু না জানালে ${KFormat.weekdayAndDay(context, closesAt)} অর্ডারটা নিজে থেকে শেষ হবে।',
          key: const ValueKey('order-closes'),
          textAlign: TextAlign.center,
          style: style.bodySmall,
        ),
      ],
      const SizedBox(height: KSpacing.md),
      Card(
        child: Column(
          children: [
            _Fact('কবের মধ্যে', KFormat.weekdayAndDay(context, order.neededBy)),
            _Fact(
              'নেবেন কীভাবে?',
              KaajLocalizations.text(
                context,
                order.isDelivery ? 'ডেলিভারি' : 'নিজে নিয়ে আসবেন',
              ),
            ),
            for (final answer in order.answers)
              _Fact(
                language == 'en' && answer.labelEn.isNotEmpty
                    ? answer.labelEn
                    : answer.labelBn,
                answer.value,
              ),
            if (order.wishes case final wishes?) _Fact('কেমন চান?', wishes),
          ],
        ),
      ),
      if (order.photos.isNotEmpty) ...[
        const SizedBox(height: KSpacing.sm),
        Wrap(
          spacing: 9,
          runSpacing: 9,
          children: [
            for (final photo in order.photos)
              GestureDetector(
                onTap: () => showDialog<void>(
                  context: context,
                  builder: (_) => Dialog(
                    child: InteractiveViewer(
                      child: KNetworkImage(url: photo.url, fit: BoxFit.contain),
                    ),
                  ),
                ),
                child: KNetworkImage(
                  url: photo.url,
                  width: 104,
                  height: 104,
                  borderRadius: BorderRadius.circular(14),
                  semanticLabel: KaajLocalizations.text(
                    context,
                    'ক্রেতার দেওয়া ছবি',
                  ),
                ),
              ),
          ],
        ),
      ],
      const SizedBox(height: KSpacing.sm),
      Card(
        child: ListTile(
          leading: const CircleAvatar(
            backgroundColor: KColors.surfaceAlt,
            foregroundColor: KColors.primary,
            child: Icon(Icons.person_outline),
          ),
          title: Text(order.personName),
          subtitle: Wrap(
            spacing: 6,
            runSpacing: 4,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              KLocalizedText(order.isSelling ? 'ক্রেতা' : 'বিক্রেতা'),
              if (order.isPersonVerified) const HomemadeMark.verified(),
            ],
          ),
          trailing: order.conversationId == null
              ? null
              : IconButton.filledTonal(
                  key: const ValueKey('order-chat'),
                  tooltip: KaajLocalizations.text(context, 'কথা বলুন'),
                  onPressed: () => context.push(
                    AppRoutes.chatThread(order.conversationId!),
                    extra: ChatThreadArgs(
                      jobTitle: order.title,
                      otherName: order.personName,
                      otherUserId: order.personId,
                    ),
                  ),
                  icon: const Icon(Icons.chat_bubble_outline),
                ),
        ),
      ),
      if (order.review case final review?) ...[
        const SizedBox(height: KSpacing.sm),
        Card(
          child: ListTile(
            title: Text('★' * review.rating),
            subtitle: review.text.isEmpty ? null : Text(review.text),
          ),
        ),
      ],
      if (order.actions.contains(HomemadeAction.review)) ...[
        const SizedBox(height: KSpacing.md),
        _ReviewForm(
          isBusy: _isBusy,
          onSend: (rating, text) => _run(
            (repository) => repository.review(order.id, rating, text),
            done: 'রিভিউ জমা হয়েছে। ধন্যবাদ!',
          ),
        ),
      ],
    ];
  }

  /// One main step, and the way out beside it.
  Widget? _buttons(HomemadeOrder order) {
    final can = order.actions.contains;
    final (String, VoidCallback)? main = can(HomemadeAction.agree)
        ? (
            'রাজি',
            () => _run(
              (repository) => repository.agree(order.id, order.offer!),
              done: order.advance == null
                  ? 'অর্ডার পাকা। এবার বানানো শুরু হবে।'
                  : 'এবার অগ্রিম দিলেই অর্ডার কনফার্ম।',
            ),
          )
        : can(HomemadeAction.received)
        ? ('পণ্য পেয়েছি', () => _received(order))
        : can(HomemadeAction.handOver)
        ? (
            'পণ্য দিয়ে দিয়েছি',
            () => _run(
              (repository) => repository.handOver(order.id),
              done: 'ক্রেতাকে জানানো হয়েছে।',
            ),
          )
        : can(HomemadeAction.start)
        ? (
            'বানানো শুরু করলাম',
            () => _run(
              (repository) => repository.start(order.id),
              done: 'ক্রেতাকে জানানো হয়েছে।',
            ),
          )
        : can(HomemadeAction.ready)
        ? (
            'তৈরি হয়ে গেছে',
            () => _run(
              (repository) => repository.ready(order.id),
              done: 'ক্রেতাকে জানানো হয়েছে।',
            ),
          )
        : can(HomemadeAction.offer)
        ? (
            order.offer == null ? 'রাজি, দাম জানাই' : 'দাম বা দিন বদলাই',
            () => _offer(order),
          )
        : null;
    final (String, VoidCallback)? out = can(HomemadeAction.decline)
        ? ('এবার না', () => _close(order, decline: true))
        : can(HomemadeAction.problem)
        ? ('সমস্যা আছে', () => _problem(order))
        : can(HomemadeAction.cancel)
        ? ('বাতিল', () => _close(order, decline: false))
        : null;
    if (main == null && out == null) return null;
    return HomemadeBottomBar(
      children: [
        Row(
          children: [
            if (out != null)
              Expanded(
                child: OutlinedButton(
                  key: const ValueKey('order-out'),
                  onPressed: _isBusy ? null : out.$2,
                  child: KLocalizedText(out.$1, textAlign: TextAlign.center),
                ),
              ),
            if (main != null && out != null) const SizedBox(width: 10),
            if (main != null)
              Expanded(
                flex: 2,
                child: KPrimaryButton(
                  label: main.$1,
                  isLoading: _isBusy,
                  onPressed: main.$2,
                ),
              ),
          ],
        ),
      ],
    );
  }
}

class _Fact extends StatelessWidget {
  const _Fact(this.label, this.value);

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) => ListTile(
    dense: true,
    title: KLocalizedText(label, style: Theme.of(context).textTheme.bodySmall),
    subtitle: Text(value, style: Theme.of(context).textTheme.titleSmall),
  );
}

/// Sent, price agreed, being made, ready, received.
class _Steps extends StatelessWidget {
  const _Steps({required this.status});

  final HomemadeOrderStatus status;

  static const _labels = [
    'পাঠানো',
    'দাম ঠিক',
    'বানাচ্ছেন',
    'তৈরি',
    'হাতে পেলেন',
  ];

  @override
  Widget build(BuildContext context) {
    final done = switch (status) {
      HomemadeOrderStatus.requested || HomemadeOrderStatus.offered => 1,
      HomemadeOrderStatus.agreed => 2,
      HomemadeOrderStatus.confirmed => 3,
      HomemadeOrderStatus.ready => 4,
      _ => 5,
    };
    final style = Theme.of(context).textTheme.labelSmall;
    return ExcludeSemantics(
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          for (final (index, label) in _labels.indexed)
            Expanded(
              child: Column(
                children: [
                  Icon(
                    index < done ? Icons.check_circle : Icons.circle_outlined,
                    size: 20,
                    color: index < done ? KColors.primary : KColors.border,
                  ),
                  const SizedBox(height: 3),
                  KLocalizedText(
                    label,
                    textAlign: TextAlign.center,
                    style: style?.copyWith(
                      color: index < done
                          ? KColors.primary
                          : KColors.textSecondary,
                    ),
                  ),
                ],
              ),
            ),
        ],
      ),
    );
  }
}

/// The seller's answer: the whole price and the day it will be ready.
class _OfferSheet extends StatefulWidget {
  const _OfferSheet({required this.order});

  final HomemadeOrder order;

  @override
  State<_OfferSheet> createState() => _OfferSheetState();
}

class _OfferSheetState extends State<_OfferSheet> {
  final _form = GlobalKey<FormState>();
  late final _total = TextEditingController(
    text:
        '${((widget.order.offer?.total ?? widget.order.estimate).poisha / 100).round()}',
  );
  late final _note = TextEditingController(text: widget.order.offer?.note);
  late DateTime _readyBy = widget.order.offer?.readyBy ?? widget.order.neededBy;

  @override
  void dispose() {
    _total.dispose();
    _note.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => SafeArea(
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
            KLocalizedText(
              'দাম আর দিন জানান',
              style: Theme.of(context).textTheme.titleLarge,
            ),
            const SizedBox(height: KSpacing.md),
            KTextField(
              label: 'মোট দাম (টাকা)',
              controller: _total,
              keyboardType: TextInputType.number,
              helperText: 'ডেলিভারি খরচ থাকলে যোগ করে লিখুন।',
              validator: (value) {
                final taka = int.tryParse((value ?? '').trim());
                return taka == null || taka < 1 || taka > 99999999
                    ? 'মোট কত টাকা, লিখুন।'
                    : null;
              },
            ),
            const SizedBox(height: KSpacing.sm),
            DayField(
              label: 'কবে তৈরি থাকবে',
              day: _readyBy,
              onChanged: (day) => setState(() => _readyBy = day),
            ),
            const SizedBox(height: KSpacing.sm),
            KTextField(
              label: 'ক্রেতাকে কিছু বলবেন? (ঐচ্ছিক)',
              controller: _note,
              maxLines: 3,
              minLines: 1,
              validator: (value) => (value ?? '').length > 500
                  ? '৫০০ অক্ষরের মধ্যে লিখুন।'
                  : null,
            ),
            const SizedBox(height: KSpacing.md),
            KPrimaryButton(
              label: 'ক্রেতাকে পাঠান',
              onPressed: () {
                if (!_form.currentState!.validate()) return;
                Navigator.pop(context, (
                  total: Money(int.parse(_total.text.trim()) * 100),
                  readyBy: _readyBy,
                  note: _note.text.trim(),
                ));
              },
            ),
            const SizedBox(height: 6),
            KLocalizedText(
              'পাঠালে দুজনের চ্যাট খুলবে। ক্রেতা রাজি হলে তবেই অর্ডার পাকা।',
              textAlign: TextAlign.center,
              style: Theme.of(context).textTheme.bodySmall,
            ),
          ],
        ),
      ),
    ),
  );
}

class _ReviewForm extends StatefulWidget {
  const _ReviewForm({required this.isBusy, required this.onSend});

  final bool isBusy;
  final void Function(int rating, String text) onSend;

  @override
  State<_ReviewForm> createState() => _ReviewFormState();
}

class _ReviewFormState extends State<_ReviewForm> {
  final _text = TextEditingController();
  int _rating = 0;

  @override
  void dispose() {
    _text.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Card(
    child: Padding(
      padding: const EdgeInsets.all(KSpacing.md),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          KLocalizedText(
            'কেমন লাগল?',
            style: Theme.of(context).textTheme.titleMedium,
          ),
          Wrap(
            children: [
              for (var star = 1; star <= 5; star++)
                IconButton(
                  key: ValueKey('star-$star'),
                  tooltip: KFormat.count(context, star),
                  isSelected: star <= _rating,
                  onPressed: () => setState(() => _rating = star),
                  icon: Icon(
                    star <= _rating
                        ? Icons.star_rounded
                        : Icons.star_outline_rounded,
                    size: 34,
                    color: const Color(0xFFE09A1A),
                  ),
                ),
            ],
          ),
          const SizedBox(height: KSpacing.sm),
          TextField(
            controller: _text,
            maxLength: 500,
            minLines: 1,
            maxLines: 4,
            decoration: InputDecoration(
              labelText: KaajLocalizations.text(
                context,
                'দুই কথা লিখুন (ঐচ্ছিক)',
              ),
            ),
          ),
          KPrimaryButton(
            label: 'রিভিউ দিন',
            isLoading: widget.isBusy,
            onPressed: _rating == 0
                ? null
                : () => widget.onSend(_rating, _text.text.trim()),
          ),
        ],
      ),
    ),
  );
}
