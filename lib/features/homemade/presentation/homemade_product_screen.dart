import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:share_plus/share_plus.dart';

import '../../../core/errors/error_mapper.dart';
import '../../../core/formatting/kaaj_format.dart';
import '../../../core/localization/kaaj_localizations.dart';
import '../../../core/routing/app_router.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/widgets/k_error_state.dart';
import '../../../core/widgets/k_localized_text.dart';
import '../../../core/widgets/k_network_image.dart';
import '../../../core/widgets/k_primary_button.dart';
import '../../../core/widgets/k_section_title.dart';
import '../../browse/sign_up_sheet.dart';
import '../domain/homemade_models.dart';
import '../homemade_paths.dart';
import 'homemade_providers.dart';
import 'homemade_widgets.dart';

/// Opens for anyone who has the link, also without the app.
String productLink(String id) =>
    'https://kaajapp.abusufyan.online/app/#${HomemadePaths.guestProduct(id)}';

/// One product: photos, price, how long it takes, who makes it.
class HomemadeProductScreen extends ConsumerWidget {
  const HomemadeProductScreen({
    required this.productId,
    this.isGuest = false,
    super.key,
  });

  final bool isGuest;
  final String productId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final key = (id: productId, isGuest: isGuest);
    final loaded = ref.watch(homemadeProductProvider(key));
    final product = loaded.valueOrNull;
    return Scaffold(
      appBar: AppBar(
        leading: guestHomeButton(context, isGuest: isGuest),
        title: const KLocalizedText('ঘরে তৈরি'),
        actions: [
          if (product != null)
            IconButton(
              tooltip: KaajLocalizations.text(context, 'শেয়ার'),
              onPressed: () => SharePlus.instance.share(
                ShareParams(
                  text: '${product.title}\n${productLink(product.id)}',
                ),
              ),
              icon: const Icon(Icons.share_outlined),
            ),
          if (product != null &&
              !isGuest &&
              product.ordering != HomemadeOrdering.own)
            IconButton(
              key: const ValueKey('homemade-report'),
              tooltip: KaajLocalizations.text(context, 'রিপোর্ট করুন'),
              onPressed: () => context.push(
                AppRoutes.report('HOMEMADE_PRODUCT', product.id),
              ),
              icon: const Icon(Icons.flag_outlined),
            ),
        ],
      ),
      bottomNavigationBar: product == null
          ? null
          : _bottom(context, ref, product),
      body: loaded.when(
        skipLoadingOnRefresh: true,
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (error, _) => HomemadePage(
          children: [
            KErrorState(
              failure: ErrorMapper.from(error),
              retryLabel: 'আবার চেষ্টা করুন',
              onRetry: () => ref.invalidate(homemadeProductProvider(key)),
            ),
          ],
        ),
        data: (product) => HomemadePage(
          onRefresh: () async {
            ref.invalidate(homemadeProductProvider(key));
            await ref
                .read(homemadeProductProvider(key).future)
                .then<void>((_) {}, onError: (_) {});
          },
          children: _body(context, product),
        ),
      ),
    );
  }

  List<Widget> _body(BuildContext context, HomemadeProduct product) {
    final style = Theme.of(context).textTheme;
    final language = Localizations.localeOf(context).languageCode;
    final facts = <(IconData, String, String)>[
      (
        Icons.schedule_rounded,
        'সময় লাগে',
        daysText(context, product.daysNeeded),
      ),
      if (product.leftThisMonth case final left?)
        (
          Icons.inventory_2_outlined,
          'এ মাসে আর পারবেন',
          quantityText(context, left, product.unit),
        ),
      (
        Icons.local_shipping_outlined,
        'পাবেন কীভাবে',
        [
          if (product.canPickup)
            KaajLocalizations.text(context, 'নিজে নিয়ে আসবেন'),
          if (product.canDeliver) KaajLocalizations.text(context, 'ডেলিভারি'),
        ].join(', '),
      ),
      (Icons.place_outlined, 'এলাকা', product.area.nameFor(language)),
    ];
    return [
      _Photos(product: product),
      const SizedBox(height: KSpacing.md),
      Text(product.title, style: style.titleLarge),
      Text(
        unitPriceText(context, product),
        style: style.headlineSmall?.copyWith(
          color: KColors.primary,
          fontWeight: FontWeight.w700,
        ),
      ),
      if (product.womenBuyersOnly || product.isPaused) ...[
        const SizedBox(height: KSpacing.sm),
        Wrap(
          spacing: 6,
          runSpacing: 6,
          children: [
            if (product.womenBuyersOnly) const HomemadeMark.womenOnly(),
            if (product.isPaused) const HomemadeMark.paused(),
          ],
        ),
      ],
      ..._orderingNote(context, product),
      if (product.description?.trim().isNotEmpty ?? false) ...[
        const SizedBox(height: KSpacing.md),
        Text(product.description!),
      ],
      const SizedBox(height: KSpacing.md),
      Card(
        child: Column(
          children: [
            for (final (index, (icon, label, value)) in facts.indexed) ...[
              if (index > 0) const Divider(height: 1),
              ListTile(
                leading: Icon(icon, color: KColors.primary),
                title: KLocalizedText(label, style: style.bodySmall),
                subtitle: Text(value, style: style.titleSmall),
              ),
            ],
          ],
        ),
      ),
      const SizedBox(height: KSpacing.sm),
      Card(
        child: ListTile(
          leading: const CircleAvatar(
            backgroundColor: KColors.surfaceAlt,
            foregroundColor: KColors.primary,
            child: Icon(Icons.person_outline),
          ),
          title: Text(product.sellerName),
          subtitle: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              if (product.rating case final rating?)
                Text(
                  '★ ${rating.average} '
                  '(${KFormat.count(context, rating.count)})',
                ),
              if (product.shopAbout case final about?) Text(about),
              if (product.isSellerVerified)
                const Padding(
                  padding: EdgeInsets.only(top: 4),
                  child: HomemadeMark.verified(),
                ),
            ],
          ),
        ),
      ),
      if (product.reviews.isNotEmpty) ...[
        const SizedBox(height: KSpacing.md),
        const KSectionTitle('রিভিউ'),
        for (final review in product.reviews)
          Card(
            margin: const EdgeInsets.only(top: KSpacing.sm),
            child: ListTile(
              title: Text(review.text),
              subtitle: Text('${'★' * review.rating}  ${review.product}'),
            ),
          ),
      ],
    ];
  }

  /// Why this person cannot order, with the way out where there is one.
  List<Widget> _orderingNote(BuildContext context, HomemadeProduct product) {
    final note = switch (product.ordering) {
      HomemadeOrdering.womenOnly => (
        'এই দোকান শুধু নারী ক্রেতার অর্ডার নেয়',
        'একই রকম জিনিস আরও অনেকে বানান, তাঁদেরটা দেখুন।',
      ),
      HomemadeOrdering.identityRequired => (
        'একবার পরিচয় যাচাই করুন',
        'এই দোকান শুধু যাচাই করা নারী ক্রেতার অর্ডার নেয়। NID দিন, KAAJ টিম দেখে জানাবে। বিক্রেতা আপনার NID দেখবেন না।',
      ),
      HomemadeOrdering.paused => (
        'এখন অর্ডার বন্ধ',
        'বিক্রেতা আবার চালু করলে অর্ডার দিতে পারবেন।',
      ),
      _ => null,
    };
    if (note == null) return const [];
    return [
      const SizedBox(height: KSpacing.md),
      Card(
        key: const ValueKey('homemade-note'),
        color: KColors.softSecondary,
        child: ListTile(
          title: KLocalizedText(note.$1),
          subtitle: KLocalizedText(note.$2),
        ),
      ),
    ];
  }

  Widget? _bottom(
    BuildContext context,
    WidgetRef ref,
    HomemadeProduct product,
  ) {
    if (isGuest) {
      return HomemadeBottomBar(
        children: [
          KPrimaryButton(
            label: 'অর্ডার করুন',
            onPressed: () => askToSignUp(
              context,
              ref,
              title: 'অর্ডারটা দিতে চান?',
              body: 'নম্বর দিয়ে সাইন আপ করুন। শেষ হলে এই পণ্যেই ফিরে আসবেন।',
              returnTo: HomemadePaths.product(product.id),
            ),
          ),
        ],
      );
    }
    final (label, onPressed) = switch (product.ordering) {
      HomemadeOrdering.own => (
        'পণ্যটা বদলান',
        () => context.push(HomemadePaths.editProduct(product.id)),
      ),
      HomemadeOrdering.identityRequired => (
        'পরিচয় যাচাই করুন',
        () => context.push(AppRoutes.verification),
      ),
      HomemadeOrdering.womenOnly => (
        'একই রকম পণ্য দেখুন',
        () => context.push(HomemadePaths.list),
      ),
      HomemadeOrdering.paused => ('অর্ডার করুন', null),
      _ => (
        'অর্ডার করুন',
        () => context.push(HomemadePaths.orderForm(product.id)),
      ),
    };
    return HomemadeBottomBar(
      children: [
        KPrimaryButton(label: label, onPressed: onPressed),
        if (product.ordering == HomemadeOrdering.open) ...[
          const SizedBox(height: 6),
          KLocalizedText(
            'টাকা দেবেন পণ্য হাতে পেয়ে',
            textAlign: TextAlign.center,
            style: Theme.of(context).textTheme.bodySmall,
          ),
        ],
      ],
    );
  }
}

class _Photos extends StatelessWidget {
  const _Photos({required this.product});

  final HomemadeProduct product;

  @override
  Widget build(BuildContext context) {
    if (product.photos.length < 2) {
      return HomemadePicture(
        url: product.photos.firstOrNull?.url,
        icon: product.kindIcon,
        height: 240,
        radius: 18,
      );
    }
    return SizedBox(
      height: 240,
      child: ListView.separated(
        scrollDirection: Axis.horizontal,
        itemCount: product.photos.length,
        separatorBuilder: (_, _) => const SizedBox(width: 9),
        itemBuilder: (_, index) => KNetworkImage(
          url: product.photos[index].url,
          width: 280,
          height: 240,
          borderRadius: BorderRadius.circular(18),
        ),
      ),
    );
  }
}
