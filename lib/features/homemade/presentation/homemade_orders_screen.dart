import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/errors/error_mapper.dart';
import '../../../core/formatting/kaaj_format.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/widgets/k_choice_row.dart';
import '../../../core/widgets/k_empty_state.dart';
import '../../../core/widgets/k_error_state.dart';
import '../../../core/widgets/k_localized_text.dart';
import '../../../core/widgets/load_more.dart';
import '../domain/homemade_models.dart';
import '../homemade_paths.dart';
import 'homemade_providers.dart';
import 'homemade_widgets.dart';

/// Where an order stands, in the words of the person reading.
String orderStatusText(HomemadeOrder order) => switch (order.status) {
  HomemadeOrderStatus.requested =>
    order.isSelling ? 'আপনার জবাবের অপেক্ষায়' : 'বিক্রেতার জবাবের অপেক্ষায়',
  HomemadeOrderStatus.offered =>
    order.isSelling ? 'ক্রেতার রাজি হওয়ার অপেক্ষায়' : 'দাম দেখে জানান',
  HomemadeOrderStatus.agreed =>
    order.isSelling
        ? 'ক্রেতার অগ্রিমের অপেক্ষায়'
        : 'অগ্রিম দিলে অর্ডার কনফার্ম',
  HomemadeOrderStatus.confirmed =>
    order.isSelling ? 'বানাচ্ছেন' : 'বিক্রেতা বানাচ্ছেন',
  HomemadeOrderStatus.ready when order.hasProblem => 'সমস্যা মেটানো হচ্ছে',
  HomemadeOrderStatus.ready when order.isHandedOver =>
    order.isSelling ? 'ক্রেতার উত্তরের অপেক্ষায়' : 'পণ্য হাতে পেয়েছেন?',
  HomemadeOrderStatus.ready =>
    order.isSelling ? 'তৈরি, দেওয়া বাকি' : 'তৈরি, নিয়ে নিন',
  HomemadeOrderStatus.received => 'শেষ হয়েছে',
  HomemadeOrderStatus.declined => 'এবার হয়নি',
  HomemadeOrderStatus.cancelled => 'বাতিল',
};

/// Orders the person sent, or got for what they make.
class HomemadeOrdersScreen extends ConsumerStatefulWidget {
  const HomemadeOrdersScreen({this.selling = false, super.key});

  final bool selling;

  @override
  ConsumerState<HomemadeOrdersScreen> createState() =>
      _HomemadeOrdersScreenState();
}

class _HomemadeOrdersScreenState extends ConsumerState<HomemadeOrdersScreen> {
  final _more = MorePages<HomemadeOrder>();
  late bool _selling = widget.selling;

  @override
  Widget build(BuildContext context) {
    final provider = homemadeOrdersProvider(_selling);
    return Scaffold(
      appBar: AppBar(title: const KLocalizedText('ঘরে তৈরির অর্ডার')),
      body: HomemadePage(
        onRefresh: () async {
          ref.invalidate(provider);
          await ref.read(provider.future).then<void>((_) {}, onError: (_) {});
        },
        children: [
          KChoiceRow<bool>(
            value: _selling,
            options: const [
              (
                icon: Icons.shopping_bag_outlined,
                label: 'আমি কিনছি',
                value: false,
              ),
              (
                icon: Icons.storefront_outlined,
                label: 'আমি বানাচ্ছি',
                value: true,
              ),
            ],
            onChanged: (value) => setState(() => _selling = value),
          ),
          const SizedBox(height: KSpacing.sm),
          ...ref
              .watch(provider)
              .when(
                skipLoadingOnRefresh: true,
                loading: () => const [
                  Padding(
                    padding: EdgeInsets.all(KSpacing.xl),
                    child: Center(child: CircularProgressIndicator()),
                  ),
                ],
                error: (error, _) => [
                  KErrorState(
                    failure: ErrorMapper.from(error),
                    retryLabel: 'আবার চেষ্টা করুন',
                    onRetry: () => ref.invalidate(provider),
                  ),
                ],
                data: _orders,
              ),
        ],
      ),
    );
  }

  List<Widget> _orders(List<HomemadeOrder> first) {
    final items = _more.merge(first);
    if (items.isEmpty) {
      return [
        KEmptyState(
          icon: Icons.shopping_bag_outlined,
          title: 'এখনো কোনো অর্ডার নেই',
          message: _selling
              ? 'দোকানের পণ্য ফেসবুক বা হোয়াটসঅ্যাপে শেয়ার করুন।'
              : 'ঘরে তৈরি জিনিস দেখে প্রথম অর্ডারটা দিন।',
          actionLabel: _selling ? 'আমার দোকান' : 'পণ্য দেখুন',
          onAction: () =>
              context.push(_selling ? HomemadePaths.shop : HomemadePaths.list),
        ),
      ];
    }
    return [
      for (final order in items)
        Card(
          margin: const EdgeInsets.only(top: KSpacing.sm),
          clipBehavior: Clip.antiAlias,
          child: ListTile(
            key: ValueKey('homemade-order-${order.id}'),
            leading: HomemadePicture(
              url: order.photoUrl,
              icon: order.icon,
              width: 52,
              height: 52,
              radius: 12,
            ),
            title: Text(
              '${order.title}, '
              '${quantityText(context, order.quantity, order.unit)}',
            ),
            subtitle: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  '${order.personName} · '
                  '${KFormat.money(context, order.offer?.total ?? order.estimate)}',
                ),
                KLocalizedText(
                  orderStatusText(order),
                  style: TextStyle(
                    color: order.status.isClosed
                        ? KColors.textSecondary
                        : KColors.primary,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ],
            ),
            trailing: const Icon(Icons.chevron_right_rounded),
            onTap: () => context.push(HomemadePaths.order(order.id)),
          ),
        ),
      if (_more.hasMore)
        LoadMoreButton(
          loading: _more.loading,
          failed: _more.failed,
          onPressed: () => _more.loadNext(
            (cursor) => ref
                .read(homemadeRepositoryProvider)
                .orders(selling: _selling, cursor: cursor),
            () {
              if (mounted) setState(() {});
            },
          ),
        ),
    ];
  }
}
