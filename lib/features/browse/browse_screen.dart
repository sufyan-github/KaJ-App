import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/errors/error_mapper.dart';
import '../../core/formatting/kaaj_format.dart';
import '../../core/localization/kaaj_localizations.dart';
import '../../core/routing/app_router.dart';
import '../../core/routing/return_to.dart';
import '../../core/theme/app_theme.dart';
import '../../core/widgets/k_error_message.dart';
import '../../core/widgets/k_fact_tile.dart';
import '../../core/widgets/k_localized_text.dart';
import '../../core/widgets/k_primary_button.dart';
import '../../core/widgets/load_more.dart';
import '../catalog/domain/entities/catalog_category.dart';
import '../catalog/presentation/category_grid.dart';
import '../catalog/presentation/controllers/catalog_providers.dart';
import '../home/domain/today_jobs.dart';
import '../home/presentation/widgets/home_hub_widgets.dart' show HomeSearchBar;
import '../home/presentation/widgets/job_tile.dart';
import '../homemade/homemade_paths.dart';
import '../homemade/presentation/home_homemade.dart';
import '../homemade/presentation/homemade_providers.dart';
import 'browse_hero.dart';
import 'browse_providers.dart';
import 'built_in_services.dart';
import 'feature_preview.dart';
import 'sign_up_sheet.dart';

/// The front page, for anyone without an account: pictures of the work,
/// services, home-made things, open jobs and courses to look at.
/// Going further asks for a sign-up and then comes back to the same thing.
class BrowseScreen extends ConsumerStatefulWidget {
  const BrowseScreen({super.key});

  @override
  ConsumerState<BrowseScreen> createState() => _BrowseScreenState();
}

class _BrowseScreenState extends ConsumerState<BrowseScreen> {
  /// So that the rest of the page is not far below a long list.
  static const _firstJobs = 4;

  final _more = MorePages<TodayJob>();
  final _jobsKey = GlobalKey();
  String? _categoryId;

  /// All open jobs, not just the first few, once asked for.
  bool _allJobs = false;

  Future<void> _refresh() async {
    ref
      ..invalidate(browseCoursesProvider)
      ..invalidate(categoryTreeProvider)
      ..invalidate(homemadeKindsProvider)
      ..invalidate(homemadeProductsProvider)
      ..invalidate(browseJobsProvider(_categoryId));
    try {
      await ref.read(browseJobsProvider(_categoryId).future);
    } on Object {
      // The list shows its own error.
    }
  }

  @override
  Widget build(BuildContext context) {
    final language = Localizations.localeOf(context).languageCode;
    final jobs = ref.watch(browseJobsProvider(_categoryId));
    final tree = ref.watch(categoryTreeProvider);
    final categories = tree.valueOrNull ?? builtInServices;
    final courses =
        ref.watch(browseCoursesProvider).valueOrNull ?? const <BrowseCourse>[];
    final hasHomemade =
        ref.watch(homemadeKindsProvider).valueOrNull?.isNotEmpty ?? false;
    final products = ref.watch(homemadeProductsProvider(GuestHomemade.filter));
    final jobList = jobs.when(
      skipLoadingOnRefresh: true,
      loading: () => [
        _heading('এখন যেসব কাজ খোলা'),
        const KTilePlaceholder(),
        const SizedBox(height: KSpacing.sm),
        const KTilePlaceholder(),
      ],
      error: (error, _) => [
        const SizedBox(height: KSpacing.md),
        KErrorMessage(failure: ErrorMapper.from(error)),
        TextButton(
          onPressed: _refresh,
          child: const KLocalizedText('আবার চেষ্টা করুন'),
        ),
      ],
      data: _jobs,
    );
    return Scaffold(
      bottomNavigationBar: _StartBar(onStart: _signUp),
      body: LayoutBuilder(
        builder: (context, constraints) {
          final isWide = constraints.maxWidth >= 900;
          return BrowseStatusBar(
            child: RefreshIndicator(
              onRefresh: _refresh,
              // Built whole, so "find work" can move to the jobs below.
              child: SingleChildScrollView(
                physics: const AlwaysScrollableScrollPhysics(),
                child: Column(
                  children: [
                    BrowseHero(
                      isWide: constraints.maxWidth >= 640,
                      onFindWork: _findWork,
                      onFindPeople: _askPeople,
                      onLogin: _login,
                    ),
                    SafeArea(
                      top: false,
                      child: ConstrainedBox(
                        constraints: BoxConstraints(
                          maxWidth: isWide ? BrowseHero.pageWidth : 640,
                        ),
                        child: Padding(
                          padding: const EdgeInsets.all(KSpacing.md),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: [
                              HomeSearchBar(
                                label: 'কী সেবা লাগবে?',
                                onTap: _askSearch,
                              ),
                              if (categories.isNotEmpty) ...[
                                _heading('যেসব সেবা আছে'),
                                CategoryGrid(
                                  categories: categories,
                                  selectedId: _categoryId,
                                  onTap: (category) => tree.hasValue
                                      ? _choose(category)
                                      : _askSearch(),
                                  onHomemade: hasHomemade
                                      ? () => context.push(
                                          HomemadePaths.guestList,
                                        )
                                      : null,
                                ),
                              ],
                              if (isWide &&
                                  (products.valueOrNull?.isNotEmpty ?? false))
                                Row(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    const Expanded(child: GuestHomemade()),
                                    const SizedBox(width: KSpacing.lg),
                                    Expanded(
                                      child: Padding(
                                        // Level with the title beside it, whose
                                        // button makes it taller.
                                        padding: const EdgeInsets.only(top: 9),
                                        child: Column(
                                          crossAxisAlignment:
                                              CrossAxisAlignment.stretch,
                                          children: jobList,
                                        ),
                                      ),
                                    ),
                                  ],
                                )
                              else ...[
                                const GuestHomemade(),
                                ...jobList,
                              ],
                              if (courses.isNotEmpty) ...[
                                _heading('শিখুন'),
                                for (final course in courses)
                                  KFactTile(
                                    key: ValueKey('browse-course-${course.id}'),
                                    icon: Icons.school_outlined,
                                    title: language == 'en'
                                        ? course.titleEn
                                        : course.titleBn,
                                    facts: [
                                      (
                                        icon: Icons.schedule_rounded,
                                        text:
                                            '${KFormat.count(context, course.minutes)} '
                                            '${language == 'en' ? 'min' : 'মিনিট'}',
                                      ),
                                    ],
                                    onTap: () => _askToSignUp(
                                      title: 'কোর্সটা করতে চান?',
                                      body:
                                          'পাঠ আর পরীক্ষা খুলতে সাইন আপ করুন। শেষ হলে এই কোর্সেই ফিরে আসবেন।',
                                      returnTo: AppRoutes.trainingCourse(
                                        course.id,
                                      ),
                                    ),
                                  ),
                              ],
                              _heading('সাইন আপ করলে যা পাবেন'),
                              GuestFeatureGrid(onOpen: _preview),
                              _heading('KAAJ যেভাবে চলে'),
                              const _HowItWorks(),
                            ],
                          ),
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          );
        },
      ),
    );
  }

  // A second tap shows all jobs again.
  void _choose(CatalogCategory category) => setState(
    () => _categoryId = _categoryId == category.id ? null : category.id,
  );

  Widget _heading(String text) => Padding(
    padding: const EdgeInsets.only(top: 22, bottom: 10),
    child: Semantics(
      header: true,
      child: KLocalizedText(
        text,
        style: Theme.of(context).textTheme.titleMedium,
      ),
    ),
  );

  void _signUp() {
    ref.read(returnToProvider).forget();
    context.push(AppRoutes.register);
  }

  void _login() {
    ref.read(returnToProvider).forget();
    context.push(AppRoutes.phone);
  }

  void _askSearch() => _askToSignUp(
    title: 'কাজ বা মানুষ খুঁজবেন?',
    body: 'সাইন আপ শেষ হলে খোঁজার পেজে চলে যাবেন।',
    returnTo: AppRoutes.explore,
  );

  void _askPeople() => _askToSignUp(
    title: 'কাজের মানুষ খুঁজবেন?',
    body: 'সাইন আপ শেষ হলে কাজের মানুষের তালিকায় চলে যাবেন।',
    returnTo: AppRoutes.workers,
  );

  /// To the open jobs on this page; to a sign-up when there are none to show.
  void _findWork() {
    final jobs = _jobsKey.currentContext;
    if (jobs == null) return _askSearch();
    Scrollable.ensureVisible(
      jobs,
      duration: const Duration(milliseconds: 350),
      curve: Curves.easeOut,
    );
  }

  Future<void> _preview(GuestFeature feature) async {
    final wanted = await Navigator.of(context).push<bool>(
      MaterialPageRoute(builder: (_) => FeaturePreviewScreen(feature: feature)),
    );
    if (wanted != true || !mounted) return;
    ref.read(returnToProvider).remember(feature.route);
    await context.push(AppRoutes.register);
  }

  void _askPost() => _askToSignUp(
    title: 'কাজ পোস্ট করবেন?',
    body: 'সাইন আপ শেষ হলে কাজ পোস্ট করার পেজে চলে যাবেন।',
    returnTo: AppRoutes.createJob,
  );

  List<Widget> _jobs(List<TodayJob> first) {
    final items = _more.merge(first);
    if (items.isEmpty) {
      // Nothing open anywhere: the page is still full without this part. For a
      // chosen service the answer is due.
      if (_categoryId == null) return const [];
      return [
        const SizedBox(height: KSpacing.sm),
        KFactTile(
          key: const ValueKey('browse-empty'),
          icon: Icons.add_rounded,
          title: KaajLocalizations.text(
            context,
            'এই সেবায় এখন কাজ খোলা নেই। আপনার কাজটা পোস্ট করুন।',
          ),
          onTap: _askPost,
        ),
      ];
    }
    return [
      KeyedSubtree(key: _jobsKey, child: _heading('এখন যেসব কাজ খোলা')),
      for (final item in _allJobs ? items : items.take(_firstJobs))
        JobTile(
          item: item,
          onTap: () => _askToSignUp(
            title: 'কাজটা নিতে চান?',
            body:
                'পুরো বিবরণ দেখতে আর আবেদন করতে সাইন আপ করুন। শেষ হলে এই কাজেই ফিরে আসবেন।',
            returnTo: AppRoutes.jobDetail(item.job.id),
          ),
        ),
      if (!_allJobs && items.length > _firstJobs)
        TextButton(
          key: const ValueKey('browse-all-jobs'),
          onPressed: () => setState(() => _allJobs = true),
          child: const KLocalizedText('সব কাজ দেখুন'),
        )
      else if (_more.hasMore)
        LoadMoreButton(
          loading: _more.loading,
          failed: _more.failed,
          onPressed: () => _more.loadNext(
            (cursor) => ref
                .read(browseRepositoryProvider)
                .jobs(categoryId: _categoryId, cursor: cursor),
            () {
              if (mounted) setState(() {});
            },
          ),
        ),
    ];
  }

  Future<void> _askToSignUp({
    required String title,
    required String body,
    required String returnTo,
  }) => askToSignUp(context, ref, title: title, body: body, returnTo: returnTo);
}

/// Always in reach, however far the guest has looked.
class _StartBar extends StatelessWidget {
  const _StartBar({required this.onStart});

  final VoidCallback onStart;

  @override
  Widget build(BuildContext context) => Material(
    color: KColors.surface,
    child: DecoratedBox(
      decoration: const BoxDecoration(
        border: Border(top: BorderSide(color: KColors.border)),
      ),
      child: SafeArea(
        top: false,
        child: Center(
          heightFactor: 1,
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 480),
            child: Padding(
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 10),
              // At twice the text size it would cover half the page.
              child: MediaQuery.withClampedTextScaling(
                maxScaleFactor: 1.3,
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    KPrimaryButton(
                      key: const ValueKey('browse-sign-up'),
                      icon: Icons.call_outlined,
                      label: 'মোবাইল নম্বর দিয়ে শুরু করুন',
                      onPressed: onStart,
                    ),
                    const SizedBox(height: 4),
                    const SignUpPrice(),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    ),
  );
}

class _HowItWorks extends StatelessWidget {
  const _HowItWorks();

  @override
  Widget build(BuildContext context) => Card(
    child: Padding(
      padding: const EdgeInsets.all(KSpacing.md),
      child: Column(
        children: [
          for (final (index, (icon, title, note)) in const [
            (
              Icons.post_add_outlined,
              'কাজটা লিখুন',
              'কী কাজ, কোথায়, কবে, কত টাকা',
            ),
            (
              Icons.how_to_reg_outlined,
              'মানুষ বেছে নিন',
              'রেটিং আর যাচাই দেখে',
            ),
            (
              Icons.payments_outlined,
              'কাজ শেষে নগদ দিন',
              'KAAJ কোনো কমিশন নেয় না',
            ),
          ].indexed) ...[
            if (index > 0) const SizedBox(height: 14),
            Row(
              children: [
                CircleAvatar(
                  radius: 22,
                  backgroundColor: KColors.surfaceAlt,
                  foregroundColor: KColors.primary,
                  child: Icon(icon),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      KLocalizedText(
                        title,
                        style: Theme.of(context).textTheme.titleSmall,
                      ),
                      KLocalizedText(
                        note,
                        style: Theme.of(context).textTheme.bodySmall,
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ],
        ],
      ),
    ),
  );
}
