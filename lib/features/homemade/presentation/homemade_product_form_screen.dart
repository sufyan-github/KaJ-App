import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/errors/error_mapper.dart';
import '../../../core/errors/failure_copy.dart';
import '../../../core/localization/kaaj_localizations.dart';
import '../../../core/routing/leave_screen.dart';
import '../../../core/theme/app_theme.dart';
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
import 'price_helper_sheet.dart';

/// A new product, or one of the shop's to change.
class HomemadeProductFormScreen extends ConsumerWidget {
  const HomemadeProductFormScreen({this.productId, super.key});

  final String? productId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final kinds = ref.watch(homemadeKindsProvider);
    final shop = productId == null ? null : ref.watch(homemadeShopProvider);
    final error = kinds.error ?? shop?.error;
    final product = shop?.valueOrNull?.products
        .where((item) => item.id == productId)
        .firstOrNull;
    if (kinds.hasValue && (productId == null || product != null)) {
      return _ProductForm(kinds: kinds.requireValue, product: product);
    }
    final isMissing = productId != null && (shop?.hasValue ?? false);
    return Scaffold(
      appBar: AppBar(),
      body: error == null && !isMissing
          ? const Center(child: CircularProgressIndicator())
          : HomemadePage(
              children: [
                if (error == null)
                  const KLocalizedText('পণ্যটা পাওয়া যাচ্ছে না।')
                else
                  KErrorState(
                    failure: ErrorMapper.from(error),
                    retryLabel: 'আবার চেষ্টা করুন',
                    onRetry: () => ref
                      ..invalidate(homemadeKindsProvider)
                      ..invalidate(homemadeShopProvider),
                  ),
              ],
            ),
    );
  }
}

class _ProductForm extends ConsumerStatefulWidget {
  const _ProductForm({required this.kinds, required this.product});

  final List<HomemadeKind> kinds;
  final HomemadeProduct? product;

  @override
  ConsumerState<_ProductForm> createState() => _ProductFormState();
}

class _ProductFormState extends ConsumerState<_ProductForm> {
  final _form = GlobalKey<FormState>();
  final _actionKey = newActionKey();
  late final HomemadeProduct? _old = widget.product;
  late final _title = TextEditingController(text: _old?.title);
  late final _about = TextEditingController(text: _old?.description);
  late final _price = TextEditingController(
    text: _old == null ? '' : '${(_old.price.poisha / 100).round()}',
  );
  late final _days = TextEditingController(
    text: _old == null ? '' : '${_old.daysNeeded}',
  );
  late final _capacity = TextEditingController(
    text: '${_old?.monthlyCapacity ?? ''}',
  );
  late String? _kindId = widget.kinds.any((kind) => kind.id == _old?.kind.id)
      ? _old?.kind.id
      : null;
  late String? _unit = _old?.unit;
  late bool _canPickup = _old?.canPickup ?? true;
  late bool _canDeliver = _old?.canDeliver ?? false;
  late bool _isActive = _old?.isActive ?? true;
  late List<String> _photoIds = [
    for (final photo in _old?.photos ?? const <HomemadePhoto>[]) photo.id,
  ];
  bool _isUploading = false;
  bool _isSaving = false;

  @override
  void dispose() {
    for (final controller in [_title, _about, _price, _days, _capacity]) {
      controller.dispose();
    }
    super.dispose();
  }

  HomemadeKind? get _kind =>
      widget.kinds.where((kind) => kind.id == _kindId).firstOrNull;

  void _say(String message) => ScaffoldMessenger.of(context)
    ..hideCurrentSnackBar()
    ..showSnackBar(SnackBar(content: KLocalizedText(message)));

  Future<void> _save() async {
    if (!_form.currentState!.validate()) {
      return _say('লাল লেখা ঘরগুলো পূরণ করুন।');
    }
    if (_photoIds.isEmpty) return _say('অন্তত একটা ছবি দিন।');
    if (!_canPickup && !_canDeliver) {
      return _say('ক্রেতা কীভাবে পাবেন, অন্তত একটা বেছে দিন।');
    }
    setState(() => _isSaving = true);
    try {
      await ref
          .read(homemadeRepositoryProvider)
          .saveProduct(
            {
              'kindId': _kindId,
              if (_old != null) 'locationId': _old.area.id,
              'title': _title.text.trim(),
              'description': _about.text.trim(),
              'pricePoisha': '${int.parse(_price.text.trim()) * 100}',
              'unit': _unit,
              'daysNeeded': int.parse(_days.text.trim()),
              'monthlyCapacity': int.tryParse(_capacity.text.trim()),
              'canPickup': _canPickup,
              'canDeliver': _canDeliver,
              'photoIds': _photoIds,
              if (_old != null) 'isActive': _isActive,
            },
            actionKey: _actionKey,
            id: _old?.id,
          );
      _refresh();
      if (!mounted) return;
      _say(_old == null ? 'পণ্যটা দোকানে উঠেছে।' : 'সেভ হয়েছে।');
      context.leaveScreen(HomemadePaths.shop);
    } on Object catch (error) {
      if (!mounted) return;
      setState(() => _isSaving = false);
      showFailureSnack(context, error, 'সেভ হয়নি। আবার চেষ্টা করুন।');
    }
  }

  void _refresh() => ref
    ..invalidate(homemadeShopProvider)
    ..invalidate(homemadeProductsProvider)
    ..invalidate(homemadeNearbyProvider)
    ..invalidate(homemadeProductProvider);

  Future<void> _remove() async {
    final sure = await showDialog<bool>(
      context: context,
      builder: (dialog) => AlertDialog(
        title: const KLocalizedText('পণ্যটা সরাবেন?'),
        content: const KLocalizedText(
          'দোকান থেকে সরে যাবে। আগে আসা অর্ডার চলতে থাকবে।',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialog, false),
            child: const KLocalizedText('ফিরে যাই'),
          ),
          FilledButton(
            key: const ValueKey('remove-confirm'),
            style: FilledButton.styleFrom(minimumSize: const Size(0, 44)),
            onPressed: () => Navigator.pop(dialog, true),
            child: const KLocalizedText('সরিয়ে দিন'),
          ),
        ],
      ),
    );
    if (!(sure ?? false) || !mounted) return;
    setState(() => _isSaving = true);
    try {
      await ref.read(homemadeRepositoryProvider).removeProduct(_old!.id);
      _refresh();
      if (mounted) context.leaveScreen(HomemadePaths.shop);
    } on Object catch (error) {
      if (!mounted) return;
      setState(() => _isSaving = false);
      showFailureSnack(context, error, 'সরানো যায়নি। আবার চেষ্টা করুন।');
    }
  }

  String? Function(String?) _whole(int least, int most, String message) =>
      (value) {
        final number = int.tryParse((value ?? '').trim());
        return number == null || number < least || number > most
            ? message
            : null;
      };

  @override
  Widget build(BuildContext context) {
    final language = Localizations.localeOf(context).languageCode;
    final units = _kind?.units ?? const <String>[];
    return Scaffold(
      appBar: AppBar(
        title: KLocalizedText(_old == null ? 'নতুন পণ্য' : 'পণ্য বদলান'),
        actions: [
          if (_old != null)
            IconButton(
              key: const ValueKey('product-remove'),
              tooltip: KaajLocalizations.text(context, 'পণ্য সরান'),
              onPressed: _isSaving ? null : _remove,
              icon: const Icon(Icons.delete_outline),
            ),
        ],
      ),
      bottomNavigationBar: HomemadeBottomBar(
        children: [
          KPrimaryButton(
            label: _old == null ? 'দোকানে দিন' : 'সেভ করুন',
            isLoading: _isSaving,
            onPressed: _isUploading ? null : _save,
          ),
        ],
      ),
      body: Form(
        key: _form,
        child: HomemadePage(
          children: [
            const KSectionTitle('ছবি'),
            PhotoField(
              most: 5,
              initial: _old?.photos ?? const [],
              note: 'দিনের আলোয় তোলা ছবি ভালো আসে। ৫টা পর্যন্ত।',
              onChanged: (ids, {required isUploading}) => setState(() {
                _photoIds = ids;
                _isUploading = isUploading;
              }),
            ),
            const SizedBox(height: KSpacing.md),
            KTextField(
              label: 'পণ্যের নাম',
              controller: _title,
              validator: (value) {
                final length = (value ?? '').trim().length;
                return length < 3 || length > 80
                    ? '৩ থেকে ৮০ অক্ষরের মধ্যে নাম দিন।'
                    : null;
              },
            ),
            const SizedBox(height: KSpacing.sm),
            DropdownButtonFormField<String>(
              key: const ValueKey('product-kind'),
              initialValue: _kindId,
              isExpanded: true,
              decoration: InputDecoration(
                labelText: KaajLocalizations.text(context, 'ধরন'),
              ),
              items: [
                for (final kind in widget.kinds)
                  DropdownMenuItem(
                    value: kind.id,
                    child: Text(kind.name.nameFor(language)),
                  ),
              ],
              onChanged: (value) => setState(() {
                _kindId = value;
                final units = _kind?.units ?? const <String>[];
                if (!units.contains(_unit)) _unit = units.firstOrNull;
              }),
              validator: (value) => value == null
                  ? KaajLocalizations.text(context, 'ধরন বেছে দিন।')
                  : null,
            ),
            const SizedBox(height: KSpacing.sm),
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(
                  child: KTextField(
                    label: 'দাম (টাকা)',
                    controller: _price,
                    keyboardType: TextInputType.number,
                    validator: _whole(1, 999999, 'দাম লিখুন।'),
                  ),
                ),
                const SizedBox(width: KSpacing.sm),
                Expanded(
                  child: DropdownButtonFormField<String>(
                    // A new kind has its own units.
                    key: ValueKey('product-unit-$_kindId'),
                    initialValue: units.contains(_unit) ? _unit : null,
                    isExpanded: true,
                    decoration: InputDecoration(
                      labelText: KaajLocalizations.text(context, 'প্রতি'),
                    ),
                    items: [
                      for (final unit in units)
                        DropdownMenuItem(
                          value: unit,
                          child: KLocalizedText(unit),
                        ),
                    ],
                    onChanged: (value) => _unit = value,
                    validator: (value) => value == null
                        ? KaajLocalizations.text(context, 'একক বেছে দিন।')
                        : null,
                  ),
                ),
              ],
            ),
            Align(
              alignment: AlignmentDirectional.centerStart,
              child: TextButton.icon(
                key: const ValueKey('price-helper'),
                onPressed: () async {
                  final taka = await showPriceHelper(context);
                  if (taka != null) _price.text = '$taka';
                },
                icon: const Icon(Icons.calculate_outlined),
                label: const KLocalizedText('দাম কত রাখব?'),
              ),
            ),
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(
                  child: KTextField(
                    label: 'বানাতে কত দিন',
                    controller: _days,
                    keyboardType: TextInputType.number,
                    validator: _whole(1, 90, '১ থেকে ৯০ দিন।'),
                  ),
                ),
                const SizedBox(width: KSpacing.sm),
                Expanded(
                  child: KTextField(
                    label: 'মাসে কত পারবেন',
                    helperText: 'ঐচ্ছিক',
                    controller: _capacity,
                    keyboardType: TextInputType.number,
                    validator: (value) => (value ?? '').trim().isEmpty
                        ? null
                        : _whole(1, 10000, '১ থেকে ১০,০০০।')(value),
                  ),
                ),
              ],
            ),
            const SizedBox(height: KSpacing.sm),
            KTextField(
              label: 'বিস্তারিত (ঐচ্ছিক)',
              controller: _about,
              minLines: 2,
              maxLines: 6,
              validator: (value) => (value ?? '').length > 1000
                  ? '১০০০ অক্ষরের মধ্যে লিখুন।'
                  : null,
            ),
            const SizedBox(height: KSpacing.md),
            const KSectionTitle('ক্রেতা পাবেন কীভাবে?'),
            CheckboxListTile(
              contentPadding: EdgeInsets.zero,
              value: _canPickup,
              title: const KLocalizedText('নিজে নিয়ে যাবেন'),
              subtitle: const KLocalizedText('কোথা থেকে, চ্যাটে ঠিক করবেন'),
              onChanged: (value) => setState(() => _canPickup = value ?? false),
            ),
            CheckboxListTile(
              key: const ValueKey('product-deliver'),
              contentPadding: EdgeInsets.zero,
              value: _canDeliver,
              title: const KLocalizedText('ডেলিভারি দেব'),
              onChanged: (value) =>
                  setState(() => _canDeliver = value ?? false),
            ),
            if (_old != null)
              SwitchListTile(
                key: const ValueKey('product-active'),
                contentPadding: EdgeInsets.zero,
                value: _isActive,
                title: const KLocalizedText('দোকানে দেখান'),
                onChanged: (value) => setState(() => _isActive = value),
              ),
          ],
        ),
      ),
    );
  }
}
