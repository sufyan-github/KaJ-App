import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/errors/error_mapper.dart';
import '../../../core/errors/failure_copy.dart';
import '../../../core/formatting/kaaj_format.dart';
import '../../../core/localization/kaaj_localizations.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/widgets/k_empty_state.dart';
import '../../../core/widgets/k_error_state.dart';
import '../../../core/widgets/k_fact_tile.dart';
import '../../../core/widgets/k_localized_text.dart';
import '../../../core/widgets/k_primary_button.dart';
import '../../../core/widgets/k_section_title.dart';
import '../../../core/widgets/k_text_field.dart';
import '../domain/homemade_models.dart';
import '../homemade_paths.dart';
import 'homemade_payout.dart';
import 'homemade_providers.dart';
import 'homemade_widgets.dart';

/// The maker's own side: what came in this month, what to do now, and what
/// they offer.
class HomemadeShopScreen extends ConsumerWidget {
  const HomemadeShopScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final loaded = ref.watch(homemadeShopProvider);
    final shop = loaded.valueOrNull;
    return Scaffold(
      appBar: AppBar(
        title: const KLocalizedText('আমার দোকান'),
        actions: [
          if (shop != null)
            IconButton(
              key: const ValueKey('shop-settings'),
              tooltip: KaajLocalizations.text(context, 'দোকানের সেটিং'),
              onPressed: () => showModalBottomSheet<void>(
                context: context,
                isScrollControlled: true,
                showDragHandle: true,
                constraints: const BoxConstraints(maxWidth: 560),
                builder: (_) => _ShopSettings(shop: shop),
              ),
              icon: const Icon(Icons.tune_rounded),
            ),
        ],
      ),
      floatingActionButton: shop == null || shop.products.isEmpty
          ? null
          : FloatingActionButton.extended(
              key: const ValueKey('shop-add'),
              onPressed: () => context.push(HomemadePaths.newProduct),
              icon: const Icon(Icons.add_rounded),
              label: const KLocalizedText('নতুন পণ্য'),
            ),
      body: loaded.when(
        skipLoadingOnRefresh: true,
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (error, _) => HomemadePage(
          children: [
            KErrorState(
              failure: ErrorMapper.from(error),
              retryLabel: 'আবার চেষ্টা করুন',
              onRetry: () => ref.invalidate(homemadeShopProvider),
            ),
          ],
        ),
        data: (shop) => HomemadePage(
          onRefresh: () async {
            ref.invalidate(homemadeShopProvider);
            await ref
                .read(homemadeShopProvider.future)
                .then<void>((_) {}, onError: (_) {});
          },
          children: _body(context, shop),
        ),
      ),
    );
  }

  List<Widget> _body(BuildContext context, HomemadeShop shop) {
    if (shop.products.isEmpty && shop.finishedOrders == 0) {
      return [
        KEmptyState(
          icon: Icons.storefront_outlined,
          title: 'ঘরে বসে আয় শুরু করুন',
          message:
              'কাঁথা, আচার, কেক, গয়না, যা ভালো বানান তার একটা ছবি আর দাম দিন। অর্ডার এলে জানাব।',
          actionLabel: 'প্রথম পণ্য দিন',
          onAction: () => context.push(HomemadePaths.newProduct),
        ),
      ];
    }
    final style = Theme.of(context).textTheme;
    const soft = Color(0xFFC9EADA);
    return [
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
              'এই মাসে ঘরে তৈরি থেকে আয়',
              style: style.bodyMedium?.copyWith(color: soft),
            ),
            Text(
              KFormat.money(context, shop.earnedThisMonth),
              style: style.headlineMedium?.copyWith(
                color: KColors.onPrimary,
                fontWeight: FontWeight.w700,
              ),
            ),
            Text(
              [
                KaajLocalizations.isEnglish(context)
                    ? '${KFormat.count(context, shop.finishedOrders)} finished'
                    : '${KFormat.count(context, shop.finishedOrders)}টি অর্ডার শেষ',
                if (shop.rating case final rating?)
                  '★ ${rating.average} (${KFormat.count(context, rating.count)})',
              ].join(' · '),
              style: style.bodySmall?.copyWith(color: soft),
            ),
          ],
        ),
      ),
      if (shop.pausedUntil case final until?) ...[
        const SizedBox(height: KSpacing.sm),
        Card(
          color: KColors.softSecondary,
          child: ListTile(
            leading: const Icon(Icons.pause_circle_outline),
            title: const KLocalizedText('নতুন অর্ডার বন্ধ আছে'),
            subtitle: Text(KFormat.until(context, until)),
          ),
        ),
      ],
      KFactTile(
        key: const ValueKey('shop-to-answer'),
        icon: Icons.mark_email_unread_outlined,
        title: KaajLocalizations.text(context, 'জবাব দেওয়া বাকি'),
        trailing: KFormat.count(context, shop.toAnswer),
        onTap: () => context.push(HomemadePaths.sales),
      ),
      KFactTile(
        icon: Icons.handyman_outlined,
        title: KaajLocalizations.text(context, 'বানানো আর দেওয়া বাকি'),
        trailing: KFormat.count(context, shop.inProgress),
        onTap: () => context.push(HomemadePaths.sales),
      ),
      if (shop.payout.mostPercent > 0)
        KFactTile(
          key: const ValueKey('shop-payout'),
          icon: Icons.account_balance_wallet_outlined,
          title: KaajLocalizations.text(context, 'পেমেন্ট সেটিং'),
          trailing: shop.payout.advancePercent == 0
              ? KaajLocalizations.text(context, 'অগ্রিম নেন না')
              : '${KFormat.count(context, shop.payout.advancePercent)}%',
          onTap: () => showModalBottomSheet<void>(
            context: context,
            isScrollControlled: true,
            showDragHandle: true,
            constraints: const BoxConstraints(maxWidth: 560),
            builder: (_) => PayoutSheet(payout: shop.payout),
          ),
        ),
      if (shop.money.isNotEmpty) ShopMoney(shop: shop),
      const SizedBox(height: KSpacing.lg),
      const KSectionTitle('আমার পণ্য'),
      for (final product in shop.products)
        Card(
          margin: const EdgeInsets.only(top: KSpacing.sm),
          clipBehavior: Clip.antiAlias,
          child: ListTile(
            key: ValueKey('shop-product-${product.id}'),
            leading: HomemadePicture(
              url: product.photos.firstOrNull?.url,
              icon: product.kindIcon,
              width: 52,
              height: 52,
              radius: 12,
            ),
            title: Text(product.title),
            subtitle: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(unitPriceText(context, product)),
                if (product.isHidden)
                  Text(
                    '${KaajLocalizations.text(context, 'KAAJ টিম সরিয়ে রেখেছে')}'
                    '${product.hiddenReason == null ? '' : ': ${product.hiddenReason}'}',
                    style: const TextStyle(color: KColors.danger),
                  )
                else if (!product.isActive)
                  const KLocalizedText('দোকানে দেখাচ্ছে না')
                else if (product.leftThisMonth case final left?)
                  Text(
                    KaajLocalizations.isEnglish(context)
                        ? '${quantityText(context, left, product.unit)} left this month'
                        : 'এ মাসে আর ${quantityText(context, left, product.unit)}',
                  ),
              ],
            ),
            trailing: const Icon(Icons.edit_outlined),
            onTap: () => context.push(HomemadePaths.editProduct(product.id)),
          ),
        ),
      const SizedBox(height: 88),
    ];
  }
}

/// Who may order, a pause, and a line about the shop.
class _ShopSettings extends ConsumerStatefulWidget {
  const _ShopSettings({required this.shop});

  final HomemadeShop shop;

  @override
  ConsumerState<_ShopSettings> createState() => _ShopSettingsState();
}

class _ShopSettingsState extends ConsumerState<_ShopSettings> {
  late final _about = TextEditingController(text: widget.shop.about);
  late bool _womenOnly = widget.shop.womenBuyersOnly;
  late DateTime? _pausedUntil = widget.shop.pausedUntil;
  bool _isSaving = false;

  @override
  void dispose() {
    _about.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    setState(() => _isSaving = true);
    try {
      await ref
          .read(homemadeRepositoryProvider)
          .saveShop(
            about: _about.text.trim(),
            womenBuyersOnly: _womenOnly,
            pausedUntil: _pausedUntil,
          );
      ref
        ..invalidate(homemadeShopProvider)
        ..invalidate(homemadeProductProvider);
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
            KLocalizedText('দোকানের সেটিং', style: style.titleLarge),
            const SizedBox(height: KSpacing.md),
            const KSectionTitle('কে অর্ডার দিতে পারবে?'),
            RadioGroup<bool>(
              groupValue: _womenOnly,
              onChanged: (value) => setState(() => _womenOnly = value ?? false),
              child: const Column(
                children: [
                  RadioListTile<bool>(
                    value: false,
                    contentPadding: EdgeInsets.zero,
                    title: KLocalizedText('সবাই'),
                    subtitle: KLocalizedText('বেশি অর্ডার পাওয়ার সুযোগ'),
                  ),
                  RadioListTile<bool>(
                    key: ValueKey('shop-women-only'),
                    value: true,
                    contentPadding: EdgeInsets.zero,
                    title: KLocalizedText('শুধু নারী ক্রেতা'),
                    subtitle: KLocalizedText(
                      'শুধু NID দিয়ে যাচাই করা নারীরা অর্ডার দিতে পারবেন। অর্ডার কম আসতে পারে।',
                    ),
                  ),
                ],
              ),
            ),
            const Divider(),
            SwitchListTile(
              key: const ValueKey('shop-pause'),
              contentPadding: EdgeInsets.zero,
              title: const KLocalizedText('কিছুদিন অর্ডার বন্ধ'),
              subtitle: const KLocalizedText(
                'অসুস্থ বা ব্যস্ত থাকলে। আগের অর্ডার চলবে।',
              ),
              value: _pausedUntil != null,
              onChanged: (value) => setState(
                () => _pausedUntil = value
                    ? DateTime.now().add(const Duration(days: 7))
                    : null,
              ),
            ),
            if (_pausedUntil case final until?)
              DayField(
                label: 'যেদিন পর্যন্ত বন্ধ',
                day: until,
                last: const Duration(days: 364),
                onChanged: (day) => setState(() => _pausedUntil = day),
              ),
            const SizedBox(height: KSpacing.md),
            KTextField(
              label: 'দোকান সম্পর্কে দুই কথা (ঐচ্ছিক)',
              controller: _about,
              minLines: 1,
              maxLines: 3,
            ),
            const SizedBox(height: KSpacing.sm),
            KLocalizedText(
              'আপনার শুধু এলাকার নাম দেখানো হয়, ঠিকানা বা নম্বর কখনো না।',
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
    );
  }
}
