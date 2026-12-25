import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/errors/error_mapper.dart';
import '../../../core/localization/kaaj_localizations.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/widgets/k_empty_state.dart';
import '../../../core/widgets/k_error_state.dart';
import '../../../core/widgets/k_localized_text.dart';
import '../../../core/widgets/load_more.dart';
import '../domain/homemade_models.dart';
import '../homemade_paths.dart';
import 'homemade_providers.dart';
import 'homemade_widgets.dart';

/// Everything on offer, by kind or by words. A guest sees the same.
class HomemadeListScreen extends ConsumerStatefulWidget {
  const HomemadeListScreen({this.isGuest = false, super.key});

  final bool isGuest;

  @override
  ConsumerState<HomemadeListScreen> createState() => _HomemadeListScreenState();
}

class _HomemadeListScreenState extends ConsumerState<HomemadeListScreen> {
  final _more = MorePages<HomemadeProduct>();
  String? _kindId;
  String _search = '';
  Timer? _typing;

  @override
  void dispose() {
    _typing?.cancel();
    super.dispose();
  }

  void _typed(String value) {
    _typing?.cancel();
    _typing = Timer(const Duration(milliseconds: 400), () {
      if (mounted) setState(() => _search = value.trim());
    });
  }

  @override
  Widget build(BuildContext context) {
    final filter = (isGuest: widget.isGuest, kindId: _kindId, search: _search);
    final products = ref.watch(homemadeProductsProvider(filter));
    final kinds =
        ref.watch(homemadeKindsProvider).valueOrNull ?? const <HomemadeKind>[];
    final language = Localizations.localeOf(context).languageCode;
    return Scaffold(
      appBar: AppBar(
        leading: guestHomeButton(context, isGuest: widget.isGuest),
        title: const KLocalizedText('ঘরে তৈরি'),
        actions: [
          if (!widget.isGuest)
            IconButton(
              key: const ValueKey('homemade-my-orders'),
              tooltip: KaajLocalizations.text(context, 'আমার অর্ডার'),
              onPressed: () => context.push(HomemadePaths.orders),
              icon: const Icon(Icons.shopping_bag_outlined),
            ),
        ],
      ),
      body: HomemadePage(
        onRefresh: () async {
          ref.invalidate(homemadeKindsProvider);
          ref.invalidate(homemadeProductsProvider(filter));
          await ref
              .read(homemadeProductsProvider(filter).future)
              .then<void>((_) {}, onError: (_) {});
        },
        children: [
          TextField(
            key: const ValueKey('homemade-search'),
            onChanged: _typed,
            textInputAction: TextInputAction.search,
            decoration: InputDecoration(
              prefixIcon: const Icon(Icons.search_rounded),
              hintText: KaajLocalizations.text(context, 'কাঁথা, কেক, আচার...'),
            ),
          ),
          const SizedBox(height: KSpacing.sm),
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: Row(
              spacing: KSpacing.sm,
              children: [
                ChoiceChip(
                  label: const KLocalizedText('সব'),
                  selected: _kindId == null,
                  onSelected: (_) => setState(() => _kindId = null),
                ),
                for (final kind in kinds)
                  ChoiceChip(
                    key: ValueKey('homemade-kind-${kind.id}'),
                    label: Text(kind.name.nameFor(language)),
                    selected: _kindId == kind.id,
                    onSelected: (_) => setState(() => _kindId = kind.id),
                  ),
              ],
            ),
          ),
          const SizedBox(height: KSpacing.md),
          ...products.when(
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
                onRetry: () => ref.invalidate(homemadeProductsProvider(filter)),
              ),
            ],
            data: (first) {
              final items = _more.merge(first);
              if (items.isEmpty) {
                return [
                  KEmptyState(
                    icon: Icons.storefront_outlined,
                    title: _search.isEmpty && _kindId == null
                        ? 'এখনো কেউ পণ্য দেননি'
                        : 'এমন কিছু পাওয়া যায়নি',
                    message: _search.isEmpty && _kindId == null
                        ? 'আপনি ঘরে কিছু বানালে প্রথম দোকানটা আপনারই হোক।'
                        : 'অন্য শব্দ বা অন্য ধরন দিয়ে দেখুন।',
                    actionLabel: widget.isGuest ? null : 'আমার দোকান',
                    onAction: widget.isGuest
                        ? null
                        : () => context.push(HomemadePaths.shop),
                  ),
                ];
              }
              return [
                HomemadeCardGrid(
                  products: items,
                  onOpen: (product) => context.push(
                    widget.isGuest
                        ? HomemadePaths.guestProduct(product.id)
                        : HomemadePaths.product(product.id),
                  ),
                ),
                if (_more.hasMore)
                  LoadMoreButton(
                    loading: _more.loading,
                    failed: _more.failed,
                    onPressed: () => _more.loadNext(
                      (cursor) => ref
                          .read(homemadeRepositoryProvider)
                          .products(
                            isGuest: widget.isGuest,
                            kindId: _kindId,
                            search: _search.isEmpty ? null : _search,
                            cursor: cursor,
                          ),
                      () {
                        if (mounted) setState(() {});
                      },
                    ),
                  ),
              ];
            },
          ),
        ],
      ),
    );
  }
}
