import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/errors/error_mapper.dart';
import '../../core/formatting/kaaj_format.dart';
import '../../core/localization/kaaj_localizations.dart';
import '../../core/localization/locale_controller.dart';
import '../../core/routing/app_router.dart';
import '../../core/routing/return_to.dart';
import '../../core/theme/app_theme.dart';
import '../../core/widgets/k_error_message.dart';
import '../../core/widgets/k_fact_tile.dart';
import '../../core/widgets/k_localized_text.dart';
import '../../core/widgets/k_primary_button.dart';
import '../../core/widgets/load_more.dart';
import '../catalog/domain/entities/catalog_category.dart';
import '../catalog/presentation/controllers/catalog_providers.dart';
import '../home/domain/today_jobs.dart';
import '../home/presentation/widgets/job_tile.dart';
import 'browse_providers.dart';

/// The first screen without an account: open jobs and courses to look at.
/// Going further asks for a sign-up and then comes back to the same thing.
class BrowseScreen extends ConsumerStatefulWidget {
  const BrowseScreen({super.key});

  @override
  ConsumerState<BrowseScreen> createState() => _BrowseScreenState();
}

class _BrowseScreenState extends ConsumerState<BrowseScreen> {
  final _more = MorePages<TodayJob>();
  String? _categoryId;

  Future<void> _refresh() async {
    ref
      ..invalidate(browseCoursesProvider)
      ..invalidate(categoryTreeProvider)
      ..invalidate(browseJobsProvider(_categoryId));
    try {
      await ref.read(browseJobsProvider(_categoryId).future);
    } on Object {
      // The list shows its own error.
    }
  }

  @override
  Widget build(BuildContext context) {
    final style = Theme.of(context).textTheme;
    final language = Localizations.localeOf(context).languageCode;
    final jobs = ref.watch(browseJobsProvider(_categoryId));
    final courses =
        ref.watch(browseCoursesProvider).valueOrNull ?? const <BrowseCourse>[];
    return Scaffold(
      appBar: AppBar(
        automaticallyImplyLeading: false,
        centerTitle: false,
        title: const Text(
          'KAAJ',
          style: TextStyle(
            color: KColors.primary,
            letterSpacing: 1.2,
            fontWeight: FontWeight.w600,
          ),
        ),
        actions: [
          PopupMenuButton<String>(
            tooltip: KaajLocalizations.text(context, 'অ্যাপের ভাষা'),
            icon: const Icon(Icons.language_rounded),
            onSelected: (value) => ref
                .read(localeControllerProvider.notifier)
                .setLocale(Locale(value)),
            itemBuilder: (context) => const [
              PopupMenuItem(value: 'bn', child: Text('বাংলা')),
              PopupMenuItem(value: 'en', child: Text('English')),
            ],
          ),
          Padding(
            padding: const EdgeInsets.only(right: KSpacing.md),
            child: FilledButton(
              key: const ValueKey('browse-sign-up'),
              // The app's buttons fill the width; a bar has none to give.
              style: FilledButton.styleFrom(minimumSize: const Size(64, 40)),
              onPressed: () {
                ref.read(returnToProvider).forget();
                context.push(AppRoutes.register);
              },
              child: const KLocalizedText('সাইন আপ'),
            ),
          ),
        ],
      ),
      body: SafeArea(
        child: Align(
          alignment: Alignment.topCenter,
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 640),
            child: RefreshIndicator(
              onRefresh: _refresh,
              child: ListView(
                padding: const EdgeInsets.all(KSpacing.md),
                children: [
                  Semantics(
                    header: true,
                    child: KLocalizedText(
                      'রাজশাহীতে এখন যেসব কাজ খোলা',
                      style: style.titleLarge,
                    ),
                  ),
                  const SizedBox(height: KSpacing.sm),
                  _categories(language),
                  ...jobs.when(
                    skipLoadingOnRefresh: true,
                    loading: () => const [
                      SizedBox(height: KSpacing.sm),
                      KTilePlaceholder(),
                      SizedBox(height: KSpacing.sm),
                      KTilePlaceholder(),
                    ],
                    error: (error, _) => [
                      KErrorMessage(failure: ErrorMapper.from(error)),
                      TextButton(
                        onPressed: _refresh,
                        child: const KLocalizedText('আবার চেষ্টা করুন'),
                      ),
                    ],
                    data: _jobs,
                  ),
                  if (courses.isNotEmpty) ...[
                    const SizedBox(height: KSpacing.lg),
                    Semantics(
                      header: true,
                      child: KLocalizedText('শিখুন', style: style.titleMedium),
                    ),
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
                          returnTo: AppRoutes.trainingCourse(course.id),
                        ),
                      ),
                  ],
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }

  Widget _categories(String language) {
    final categories =
        ref.watch(categoryTreeProvider).valueOrNull ??
        const <CatalogCategory>[];
    if (categories.isEmpty) return const SizedBox.shrink();
    Widget chip(String? id, Widget label) => Padding(
      padding: const EdgeInsets.only(right: KSpacing.sm),
      child: ChoiceChip(
        label: label,
        selected: _categoryId == id,
        onSelected: (_) => setState(() => _categoryId = id),
      ),
    );
    return SingleChildScrollView(
      scrollDirection: Axis.horizontal,
      child: Row(
        children: [
          chip(null, const KLocalizedText('সব')),
          for (final category in categories)
            chip(category.id, Text(category.nameFor(language))),
        ],
      ),
    );
  }

  List<Widget> _jobs(List<TodayJob> first) {
    final items = _more.merge(first);
    if (items.isEmpty) {
      return [
        KFactTile(
          key: const ValueKey('browse-empty'),
          icon: Icons.add_rounded,
          title: KaajLocalizations.text(
            context,
            'এখন কোনো কাজ খোলা নেই। আপনার কাজটা পোস্ট করুন।',
          ),
          onTap: () => _askToSignUp(
            title: 'কাজ পোস্ট করবেন?',
            body: 'সাইন আপ শেষ হলে কাজ পোস্ট করার পেজে চলে যাবেন।',
            returnTo: AppRoutes.createJob,
          ),
        ),
      ];
    }
    return [
      for (final item in items)
        JobTile(
          item: item,
          onTap: () => _askToSignUp(
            title: 'কাজটা নিতে চান?',
            body:
                'পুরো বিবরণ দেখতে আর আবেদন করতে সাইন আপ করুন। শেষ হলে এই কাজেই ফিরে আসবেন।',
            returnTo: AppRoutes.jobDetail(item.job.id),
          ),
        ),
      if (_more.hasMore)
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
  }) async {
    final route = await showModalBottomSheet<String>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      constraints: const BoxConstraints(maxWidth: 560),
      builder: (_) => _SignUpSheet(title: title, body: body),
    );
    if (route == null || !mounted) return;
    ref.read(returnToProvider).remember(returnTo);
    await context.push(route);
  }
}

class _SignUpSheet extends StatelessWidget {
  const _SignUpSheet({required this.title, required this.body});

  final String body;
  final String title;

  @override
  Widget build(BuildContext context) => SafeArea(
    child: SingleChildScrollView(
      padding: const EdgeInsets.fromLTRB(
        KSpacing.lg,
        0,
        KSpacing.lg,
        KSpacing.md,
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Semantics(
            header: true,
            child: KLocalizedText(
              title,
              style: Theme.of(context).textTheme.titleLarge,
            ),
          ),
          const SizedBox(height: KSpacing.sm),
          KLocalizedText(
            body,
            style: const TextStyle(color: KColors.textSecondary),
          ),
          const SizedBox(height: KSpacing.md),
          KPrimaryButton(
            label: KaajLocalizations.text(context, 'নম্বর দিয়ে সাইন আপ'),
            onPressed: () => Navigator.pop(context, AppRoutes.register),
          ),
          const SizedBox(height: KSpacing.sm),
          OutlinedButton(
            onPressed: () => Navigator.pop(context, AppRoutes.phone),
            child: const KLocalizedText('অ্যাকাউন্ট আছে, লগইন'),
          ),
          TextButton(
            onPressed: () => Navigator.pop(context),
            child: const KLocalizedText('আরও দেখি'),
          ),
        ],
      ),
    ),
  );
}
