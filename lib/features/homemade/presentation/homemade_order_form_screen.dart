import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/errors/error_mapper.dart';
import '../../../core/errors/failure_copy.dart';
import '../../../core/formatting/kaaj_format.dart';
import '../../../core/formatting/money.dart';
import '../../../core/localization/kaaj_localizations.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/widgets/k_choice_row.dart';
import '../../../core/widgets/k_error_state.dart';
import '../../../core/widgets/k_localized_text.dart';
import '../../../core/widgets/k_primary_button.dart';
import '../../../core/widgets/k_section_title.dart';
import '../../../core/widgets/k_text_field.dart';
import '../data/homemade_repository.dart';
import '../domain/homemade_models.dart';
import '../homemade_paths.dart';
import 'homemade_providers.dart';
import 'homemade_widgets.dart';

/// How many, by when, what it should be like: sent to the seller, who
/// answers with a price. Nothing is paid here.
class HomemadeOrderFormScreen extends ConsumerWidget {
  const HomemadeOrderFormScreen({required this.productId, super.key});

  final String productId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final key = (id: productId, isGuest: false);
    return ref
        .watch(homemadeProductProvider(key))
        .when(
          skipLoadingOnRefresh: true,
          loading: () =>
              const Scaffold(body: Center(child: CircularProgressIndicator())),
          error: (error, _) => Scaffold(
            appBar: AppBar(),
            body: HomemadePage(
              children: [
                KErrorState(
                  failure: ErrorMapper.from(error),
                  retryLabel: 'আবার চেষ্টা করুন',
                  onRetry: () => ref.invalidate(homemadeProductProvider(key)),
                ),
              ],
            ),
          ),
          data: (product) => _OrderForm(product: product),
        );
  }
}

class _OrderForm extends ConsumerStatefulWidget {
  const _OrderForm({required this.product});

  final HomemadeProduct product;

  @override
  ConsumerState<_OrderForm> createState() => _OrderFormState();
}

class _OrderFormState extends ConsumerState<_OrderForm> {
  final _form = GlobalKey<FormState>();
  final _wishes = TextEditingController();
  final _answers = <String, String>{};
  late DateTime _neededBy = DateTime.now().add(
    Duration(days: widget.product.daysNeeded + 1),
  );
  late bool _isDelivery = !widget.product.canPickup;
  int _quantity = 1;
  List<String> _photoIds = const [];
  bool _isUploading = false;
  bool _isSending = false;
  bool _wasChecked = false;
  String? _sentBody;
  String _actionKey = newActionKey();

  @override
  void dispose() {
    _wishes.dispose();
    super.dispose();
  }

  Iterable<HomemadeQuestion> get _unanswered => widget.product.questions.where(
    (question) =>
        question.isRequired && (_answers[question.id] ?? '').trim().isEmpty,
  );

  Future<void> _send() async {
    setState(() => _wasChecked = true);
    if (!_form.currentState!.validate() || _unanswered.isNotEmpty) {
      ScaffoldMessenger.of(context)
        ..hideCurrentSnackBar()
        ..showSnackBar(
          const SnackBar(content: KLocalizedText('লাল লেখা ঘরগুলো পূরণ করুন।')),
        );
      return;
    }
    final body = <String, dynamic>{
      'quantity': _quantity,
      'neededBy': dayText(_neededBy),
      if (_wishes.text.trim().isNotEmpty) 'wishes': _wishes.text.trim(),
      'answers': {
        for (final MapEntry(:key, :value) in _answers.entries)
          if (value.trim().isNotEmpty) key: value.trim(),
      },
      'fulfilment': _isDelivery ? 'DELIVERY' : 'PICKUP',
      'photoIds': _photoIds,
    };
    // The same order sent again after a lost answer must not become two.
    final encoded = jsonEncode(body);
    if (_sentBody != encoded) {
      _sentBody = encoded;
      _actionKey = newActionKey();
    }
    setState(() => _isSending = true);
    try {
      final order = await ref
          .read(homemadeRepositoryProvider)
          .order(widget.product.id, body, actionKey: _actionKey);
      ref.invalidate(homemadeOrdersProvider);
      if (!mounted) return;
      ScaffoldMessenger.of(context)
        ..hideCurrentSnackBar()
        ..showSnackBar(
          const SnackBar(
            content: KLocalizedText(
              'অর্ডার পাঠানো হয়েছে। বিক্রেতা দাম আর দিন জানালে নোটিফিকেশন পাবেন।',
            ),
          ),
        );
      context.pushReplacement(HomemadePaths.order(order.id));
    } on Object catch (error) {
      if (!mounted) return;
      showFailureSnack(
        context,
        error,
        'অর্ডার পাঠানো যায়নি। আবার চেষ্টা করুন।',
      );
      // The reason may be on the product itself now: paused, or sold out.
      ref.invalidate(homemadeProductProvider);
    } finally {
      if (mounted) setState(() => _isSending = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final product = widget.product;
    final style = Theme.of(context).textTheme;
    final estimate = KFormat.money(
      context,
      Money(product.price.poisha * _quantity),
    );
    return Scaffold(
      appBar: AppBar(title: const KLocalizedText('অর্ডার')),
      bottomNavigationBar: HomemadeBottomBar(
        children: [
          KPrimaryButton(
            label: 'অর্ডার পাঠান',
            isLoading: _isSending,
            onPressed: _isUploading ? null : _send,
          ),
          const SizedBox(height: 6),
          Text(
            KaajLocalizations.isEnglish(context)
                ? 'About $estimate. You pay nothing now.'
                : 'আনুমানিক $estimate। এখনই কোনো টাকা লাগবে না।',
            textAlign: TextAlign.center,
            style: style.bodySmall,
          ),
        ],
      ),
      body: Form(
        key: _form,
        child: HomemadePage(
          children: [
            Card(
              child: ListTile(
                leading: HomemadePicture(
                  url: product.photos.firstOrNull?.url,
                  icon: product.kindIcon,
                  width: 52,
                  height: 52,
                  radius: 12,
                ),
                title: Text(product.title),
                subtitle: Text(unitPriceText(context, product)),
              ),
            ),
            const SizedBox(height: KSpacing.md),
            const KSectionTitle('কতটা লাগবে?'),
            _QuantityField(
              quantity: _quantity,
              unit: product.unit,
              onChanged: (value) => setState(() => _quantity = value),
            ),
            if (product.leftThisMonth case final left? when _quantity > left)
              Padding(
                padding: const EdgeInsets.only(top: 6),
                child: Text(
                  KaajLocalizations.isEnglish(context)
                      ? 'The seller can make ${quantityText(context, left, product.unit)} more this month. More may take longer.'
                      : 'এ মাসে আর ${quantityText(context, left, product.unit)} পারবেন। বেশি হলে সময় লাগতে পারে।',
                  style: style.bodySmall?.copyWith(color: KColors.secondary),
                ),
              ),
            const SizedBox(height: KSpacing.sm),
            DayField(
              label: 'কবের মধ্যে লাগবে',
              day: _neededBy,
              onChanged: (day) => setState(() => _neededBy = day),
            ),
            for (final question in product.questions) ..._question(question),
            const SizedBox(height: KSpacing.md),
            const KSectionTitle('কেমন চান?'),
            KTextField(
              label: 'রং, নকশা বা যা বলতে চান (ঐচ্ছিক)',
              controller: _wishes,
              minLines: 2,
              maxLines: 5,
              validator: (value) => (value ?? '').length > 1000
                  ? '১০০০ অক্ষরের মধ্যে লিখুন।'
                  : null,
            ),
            const SizedBox(height: KSpacing.sm),
            PhotoField(
              most: 3,
              note: 'ঐচ্ছিক, ৩টা পর্যন্ত। পছন্দের নকশার ছবি দিন।',
              onChanged: (ids, {required isUploading}) => setState(() {
                _photoIds = ids;
                _isUploading = isUploading;
              }),
            ),
            const SizedBox(height: KSpacing.md),
            const KSectionTitle('নেবেন কীভাবে?'),
            const SizedBox(height: KSpacing.xs),
            KChoiceRow<bool>(
              value: _isDelivery,
              options: [
                if (product.canPickup)
                  (
                    icon: Icons.storefront_outlined,
                    label: 'নিজে নিয়ে আসব',
                    value: false,
                  ),
                if (product.canDeliver)
                  (
                    icon: Icons.local_shipping_outlined,
                    label: 'ডেলিভারি',
                    value: true,
                  ),
              ],
              onChanged: (value) => setState(() => _isDelivery = value),
            ),
            const SizedBox(height: KSpacing.md),
            Row(
              children: [
                const Icon(
                  Icons.lock_outline,
                  size: 18,
                  color: KColors.textSecondary,
                ),
                const SizedBox(width: 6),
                Expanded(
                  child: KLocalizedText(
                    'আপনার নম্বর আর ঠিকানা বিক্রেতা এখন দেখবেন না।',
                    style: style.bodySmall,
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }

  List<Widget> _question(HomemadeQuestion question) {
    final language = Localizations.localeOf(context).languageCode;
    final label = question.labelFor(language);
    final isMissing =
        _wasChecked && _unanswered.any((item) => item.id == question.id);
    return [
      const SizedBox(height: KSpacing.md),
      KSectionTitle(label),
      const SizedBox(height: KSpacing.xs),
      if (question.options.isEmpty)
        TextField(
          key: ValueKey('question-${question.id}'),
          maxLength: 200,
          onChanged: (value) => setState(() => _answers[question.id] = value),
          decoration: InputDecoration(
            counterText: '',
            hintText: question.isRequired
                ? null
                : KaajLocalizations.text(context, 'ঐচ্ছিক'),
          ),
        )
      else
        Wrap(
          spacing: KSpacing.sm,
          runSpacing: KSpacing.sm,
          children: [
            for (final option in question.options)
              ChoiceChip(
                label: KLocalizedText(option),
                selected: _answers[question.id] == option,
                onSelected: (selected) => setState(
                  () => _answers[question.id] = selected ? option : '',
                ),
              ),
          ],
        ),
      if (isMissing)
        Padding(
          padding: const EdgeInsets.only(top: 6),
          child: KLocalizedText(
            'এটার উত্তর লাগবে',
            style: Theme.of(
              context,
            ).textTheme.bodySmall?.copyWith(color: KColors.danger),
          ),
        ),
    ];
  }
}

class _QuantityField extends StatefulWidget {
  const _QuantityField({
    required this.quantity,
    required this.unit,
    required this.onChanged,
  });

  final ValueChanged<int> onChanged;
  final int quantity;
  final String unit;

  @override
  State<_QuantityField> createState() => _QuantityFieldState();
}

class _QuantityFieldState extends State<_QuantityField> {
  static const _most = 10000;
  late final _text = TextEditingController(text: '${widget.quantity}');

  @override
  void dispose() {
    _text.dispose();
    super.dispose();
  }

  void _set(int value) {
    final quantity = value.clamp(1, _most);
    _text.text = '$quantity';
    widget.onChanged(quantity);
  }

  @override
  Widget build(BuildContext context) => Row(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      IconButton.outlined(
        key: const ValueKey('quantity-less'),
        tooltip: KaajLocalizations.text(context, 'কমান'),
        onPressed: widget.quantity > 1 ? () => _set(widget.quantity - 1) : null,
        icon: const Icon(Icons.remove_rounded),
      ),
      const SizedBox(width: KSpacing.sm),
      Expanded(
        child: KTextField(
          label: widget.unit,
          controller: _text,
          keyboardType: TextInputType.number,
          onChanged: (value) {
            final quantity = int.tryParse(value);
            if (quantity != null && quantity >= 1 && quantity <= _most) {
              widget.onChanged(quantity);
            }
          },
          validator: (value) {
            final quantity = int.tryParse(value ?? '');
            return quantity == null || quantity < 1 || quantity > _most
                ? '১ থেকে ১০,০০০-এর মধ্যে দিন।'
                : null;
          },
        ),
      ),
      const SizedBox(width: KSpacing.sm),
      IconButton.outlined(
        key: const ValueKey('quantity-more'),
        tooltip: KaajLocalizations.text(context, 'বাড়ান'),
        onPressed: () => _set(widget.quantity + 1),
        icon: const Icon(Icons.add_rounded),
      ),
    ],
  );
}
