import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/features/feature_gate.dart';
import '../../../core/features/feature_switches.dart';
import '../../../core/formatting/kaaj_format.dart';
import '../../../core/localization/kaaj_localizations.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/widgets/k_fact_tile.dart';
import '../../../core/widgets/k_section_title.dart';
import '../domain/homemade_models.dart';
import '../homemade_paths.dart';
import 'homemade_providers.dart';
import 'homemade_widgets.dart';

/// A row of home-made things near the person. Nothing while there is none.
class HomeHomemade extends ConsumerWidget {
  const HomeHomemade({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    if (!ref.featureOn(AppFeature.homemade)) return const SizedBox.shrink();
    return HomemadeRow(
      products:
          ref.watch(homemadeNearbyProvider).valueOrNull ??
          const <HomemadeProduct>[],
      onAll: () => context.push(HomemadePaths.list),
      onOpen: (product) => context.push(HomemadePaths.product(product.id)),
    );
  }
}

/// The same for a guest.
class GuestHomemade extends ConsumerWidget {
  const GuestHomemade({super.key});

  static const HomemadeFilter filter = (
    isGuest: true,
    kindId: null,
    search: '',
  );

  @override
  Widget build(BuildContext context, WidgetRef ref) => HomemadeRow(
    products:
        ref.watch(homemadeProductsProvider(filter)).valueOrNull ??
        const <HomemadeProduct>[],
    onAll: () => context.push(HomemadePaths.guestList),
    onOpen: (product) => context.push(HomemadePaths.guestProduct(product.id)),
  );
}

class HomemadeRow extends StatelessWidget {
  const HomemadeRow({
    required this.products,
    required this.onAll,
    required this.onOpen,
    super.key,
  });

  final VoidCallback onAll;
  final ValueChanged<HomemadeProduct> onOpen;
  final List<HomemadeProduct> products;

  @override
  Widget build(BuildContext context) {
    if (products.isEmpty) return const SizedBox.shrink();
    final scale = MediaQuery.textScalerOf(context).scale(16) / 16;
    return Column(
      key: const ValueKey('home-homemade'),
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const SizedBox(height: KSpacing.lg),
        KSectionTitle('কাছাকাছি ঘরে তৈরি', onAll: onAll),
        const SizedBox(height: KSpacing.xs),
        SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          child: IntrinsicHeight(
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              spacing: 10,
              children: [
                for (final product in products.take(8))
                  SizedBox(
                    width: 152 * scale.clamp(1, 1.6),
                    child: HomemadeCard(
                      product: product,
                      onTap: () => onOpen(product),
                    ),
                  ),
              ],
            ),
          ),
        ),
      ],
    );
  }
}

/// For someone who looks for work: earning from home, with their own shop.
class HomeEarnFromHome extends ConsumerWidget {
  const HomeEarnFromHome({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    if (!ref.featureOn(AppFeature.homemade)) return const SizedBox.shrink();
    final shop = ref.watch(homemadeShopProvider).valueOrNull;
    // An older server has no shops; then there is nothing to offer.
    if (shop == null) return const SizedBox.shrink();
    final isNew = shop.products.isEmpty;
    return Column(
      key: const ValueKey('home-earn'),
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const SizedBox(height: KSpacing.lg),
        const KSectionTitle('ঘরে বসে আয়'),
        KFactTile(
          key: const ValueKey('home-shop'),
          icon: Icons.storefront_outlined,
          title: KaajLocalizations.text(
            context,
            isNew ? 'ঘরে তৈরি জিনিস বিক্রি করুন' : 'আমার দোকান',
          ),
          trailing: isNew ? null : KFormat.money(context, shop.earnedThisMonth),
          facts: [
            if (isNew)
              (
                icon: Icons.photo_camera_outlined,
                text: KaajLocalizations.text(
                  context,
                  'কাঁথা, আচার, কেক: একটা ছবি আর দাম দিলেই শুরু',
                ),
              )
            else if (shop.toAnswer > 0)
              (
                icon: Icons.mark_email_unread_outlined,
                text: KaajLocalizations.isEnglish(context)
                    ? '${KFormat.count(context, shop.toAnswer)} to answer'
                    : '${KFormat.count(context, shop.toAnswer)}টি অর্ডারের জবাব বাকি',
              ),
          ],
          onTap: () => context.push(HomemadePaths.shop),
        ),
      ],
    );
  }
}
