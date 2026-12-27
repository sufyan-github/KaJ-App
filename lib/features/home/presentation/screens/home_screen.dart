import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../../core/errors/error_mapper.dart';
import '../../../../core/features/feature_gate.dart';
import '../../../../core/features/feature_switches.dart';
import '../../../../core/localization/kaaj_localizations.dart';
import '../../../../core/routing/app_router.dart';
import '../../../../core/theme/app_theme.dart';
import '../../../../core/widgets/k_error_state.dart';
import '../../../../core/widgets/k_localized_text.dart';
import '../../../../core/widgets/k_section_title.dart';
import '../../../../core/widgets/on_return.dart';
import '../../../../core/widgets/photo_banner.dart';
import '../../../../core/widgets/while_open.dart';
import '../../../ai/presentation/ai_suggestions.dart';
import '../../../billing/presentation/billing_providers.dart';
import '../../../billing/presentation/charge_notice_card.dart';
import '../../../catalog/presentation/category_grid.dart';
import '../../../catalog/presentation/controllers/catalog_providers.dart';
import '../../../community/presentation/community_providers.dart';
import '../../../diary/presentation/diary_providers.dart';
import '../../../homemade/homemade_paths.dart';
import '../../../homemade/presentation/home_homemade.dart';
import '../../../homemade/presentation/homemade_providers.dart';
import '../../../jobs/domain/work_card.dart';
import '../../../jobs/presentation/controllers/jobs_providers.dart';
import '../../../jobs/presentation/screens/work_screen.dart';
import '../../../notifications/presentation/controllers/notifications_providers.dart';
import '../../../notifications/presentation/phone_news_host.dart';
import '../../../profile/presentation/controllers/me_provider.dart';
import '../../../profile/presentation/controllers/my_profile_provider.dart';
import '../../../profile/presentation/widgets/profile_completeness_card.dart';
import '../../../training/presentation/widgets/my_training_card.dart';
import '../today_jobs_provider.dart';
import '../widgets/home_book_again.dart';
import '../widgets/home_hub_widgets.dart';
import '../widgets/home_mode_switch.dart';
import '../widgets/home_news.dart';
import '../widgets/home_notice_card.dart';
import '../widgets/home_open_jobs.dart';
import '../widgets/home_today.dart';
import '../widgets/home_workers.dart';

class HomeScreen extends ConsumerWidget {
  const HomeScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    // The role comes from the server, so a returning worker on a new phone
    // gets the worker home even though this phone has no onboarding draft.
    final meAsync = ref.watch(meProvider);
    final me = meAsync.valueOrNull;
    if (me == null) {
      return Scaffold(
        body: Center(
          child: meAsync.hasError
              ? KErrorState(
                  failure: ErrorMapper.from(meAsync.error!),
                  retryLabel: 'আবার চেষ্টা করুন',
                  onRetry: () => refreshMe(ref),
                )
              : const CircularProgressIndicator(),
        ),
      );
    }
    final isWorker = me.isWorker;
    final language = Localizations.localeOf(context).languageCode;
    final areaId = me.areaId;
    final areaName = me.area?.nameFor(language);
    // "Near you" is a real area filter; without an area, set one first.
    final nearYou = areaId == null || areaName == null
        ? AppRoutes.editProfile
        : AppRoutes.jobsInArea(areaId: areaId, areaName: areaName);
    final categories = ref.watch(categoryTreeProvider).valueOrNull ?? const [];
    final unreadNotifications = ref
        .watch(notificationsProvider)
        .maybeWhen(data: (inbox) => inbox.unreadCount, orElse: () => 0);
    return Scaffold(
      appBar: AppBar(
        centerTitle: false,
        titleSpacing: KSpacing.md,
        toolbarHeight:
            44 + 20 * MediaQuery.textScalerOf(context).scale(16) / 16,
        title: HomeTitle(name: me.displayName, areaName: areaName),
        automaticallyImplyLeading: false,
        actions: [
          // One spoken label: "Notifications, 2 unread", not just "2".
          Semantics(
            key: const ValueKey('home-bell'),
            button: true,
            excludeSemantics: true,
            label: bellSemanticsLabel(context, unreadNotifications),
            onTap: () => context.push(AppRoutes.notifications),
            child: IconButton(
              tooltip: KaajLocalizations.text(context, 'নোটিফিকেশন'),
              onPressed: () => context.push(AppRoutes.notifications),
              icon: Badge(
                isLabelVisible: unreadNotifications > 0,
                label: KLocalizedText(
                  unreadNotifications > 99
                      ? '৯৯+'
                      : _banglaNumber(unreadNotifications),
                ),
                child: const Icon(Icons.notifications_none_rounded),
              ),
            ),
          ),
          const SizedBox(width: KSpacing.xs),
        ],
      ),
      bottomNavigationBar: _HomeNavigation(isWorker: isWorker),
      body: SafeArea(
        top: false,
        child: WhileOpen(
          onTick: () => ref
            ..invalidate(notificationsProvider)
            ..invalidate(workProvider),
          child: OnReturn(
            onReturn: () {
              refreshMe(ref);
              ref
                ..invalidate(appNoticeProvider)
                ..invalidate(notificationsProvider)
                ..invalidate(workProvider);
            },
            child: RefreshIndicator(
              onRefresh: () async {
                refreshMe(ref);
                ref
                  ..invalidate(appNoticeProvider)
                  ..invalidate(notificationsProvider)
                  ..invalidate(subscriptionOverviewProvider)
                  ..invalidate(myProfileProvider)
                  ..invalidate(sessionsProvider('attending'))
                  ..invalidate(todayJobsProvider)
                  ..invalidate(workProvider)
                  ..invalidate(homemadeNearbyProvider)
                  ..invalidate(homemadeShopProvider)
                  ..invalidate(pastWorkersProvider)
                  ..invalidate(diaryMonthProvider);
                try {
                  ref.invalidate(assignmentsProvider);
                  await ref.read(assignmentsProvider.future);
                } on Object {
                  // Each section shows its own state; nothing to add here.
                }
              },
              child: SingleChildScrollView(
                physics: const AlwaysScrollableScrollPhysics(),
                padding: const EdgeInsets.fromLTRB(
                  KSpacing.md,
                  KSpacing.sm,
                  KSpacing.md,
                  KSpacing.xl,
                ),
                child: Center(
                  child: ConstrainedBox(
                    constraints: const BoxConstraints(maxWidth: 620),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        const HomeNews(),
                        const PhoneNewsHost(),
                        const HomeNoticeCard(),
                        const HomeChargeNotice(),
                        HomeModeSwitch(role: me.role),
                        const SizedBox(height: 12),
                        if (isWorker) ...[
                          const MyWorkCards(side: WorkSide.worker, limit: 3),
                          const SizedBox(height: 12),
                          const HomeEarnings(),
                          const HomeComingUp(),
                          const SizedBox(height: 12),
                          HomeToday(nearYouRoute: nearYou),
                          const SizedBox(height: 12),
                          HomeSearchBar(
                            label: 'কাজ অনুসন্ধান',
                            // The list of all jobs, with a box to type in.
                            onTap: () => context.push(AppRoutes.explore),
                          ),
                          if (categories.isNotEmpty) ...[
                            const SizedBox(height: KSpacing.lg),
                            const KSectionTitle('কোন কাজ খুঁজছেন?'),
                            const SizedBox(height: KSpacing.sm),
                            CategoryGrid(
                              categories: categories,
                              onTap: (category) => context.push(
                                AppRoutes.jobsForType(
                                  categoryId: category.id,
                                  categoryName: category.nameFor(language),
                                ),
                              ),
                            ),
                          ],
                          const HomeEarnFromHome(),
                        ] else ...[
                          HomeSearchBar(
                            label: 'কী সেবা লাগবে?',
                            onTap: () => context.push(AppRoutes.workers),
                          ),
                          const MyWorkCards(side: WorkSide.customer, limit: 3),
                          const SizedBox(height: 14),
                          PhotoBanner(
                            title: 'কী কাজ করাতে চান?',
                            action: 'কাজ পোস্ট করুন',
                            onTap: () => context.push(AppRoutes.createJob),
                          ),
                          if (categories.isNotEmpty) ...[
                            const SizedBox(height: KSpacing.lg),
                            const KSectionTitle('যেসব সেবা আছে'),
                            const SizedBox(height: KSpacing.sm),
                            CategoryGrid(
                              categories: categories,
                              onTap: (category) => context.push(
                                AppRoutes.createJobOf(category.id),
                              ),
                              onHomemade: ref.featureOn(AppFeature.homemade)
                                  ? () => context.push(HomemadePaths.list)
                                  : null,
                            ),
                          ],
                          const HomeHomemade(),
                          const HomeComingUp(),
                          const HomeBookAgain(),
                          const HomeWorkers(),
                          const HomeOpenJobs(),
                        ],
                        const SizedBox(height: 12),
                        HomeStatsRow(
                          isWorker: isWorker,
                          unreadNotifications: unreadNotifications,
                        ),
                        const SizedBox(height: 12),
                        const HomePillarGrid(),
                        if (isWorker) ...[
                          const SizedBox(height: KSpacing.sm),
                          const ProfileCompletenessCard(compact: true),
                          // Hidden unless KAAJ AI is on.
                          const AiSuggestionsCard(),
                          if (ref.featureOn(AppFeature.learn)) ...[
                            const SizedBox(height: KSpacing.sm),
                            const MyTrainingCard(),
                          ],
                        ] else
                          // Hidden unless KAAJ AI is on.
                          const AiSuggestionsCard(),
                        const SizedBox(height: KSpacing.lg),
                        KLocalizedText(
                          'দ্রুত যান',
                          style: Theme.of(context).textTheme.titleMedium,
                        ),
                        const SizedBox(height: KSpacing.sm),
                        HomeShortcuts(isWorker: isWorker),
                      ],
                    ),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// The customer posts from the middle; the worker's middle is their own work.
class _HomeNavigation extends StatelessWidget {
  const _HomeNavigation({required this.isWorker});

  final bool isWorker;

  @override
  Widget build(BuildContext context) => NavigationBar(
    selectedIndex: 0,
    onDestinationSelected: (index) {
      switch (index) {
        case 1:
          context.push(AppRoutes.explore);
        case 2:
          context.push(isWorker ? AppRoutes.activity : AppRoutes.createJob);
        case 3:
          context.push(AppRoutes.conversations);
        case 4:
          context.push(AppRoutes.settings);
      }
    },
    destinations: [
      NavigationDestination(
        icon: const Icon(Icons.home_outlined),
        selectedIcon: const Icon(Icons.home_rounded, color: KColors.primary),
        label: KaajLocalizations.text(context, 'হোম'),
      ),
      NavigationDestination(
        icon: const Icon(Icons.search_rounded),
        label: KaajLocalizations.text(
          context,
          isWorker ? 'কাজ খুঁজুন' : 'খুঁজুন',
        ),
      ),
      NavigationDestination(
        icon: isWorker
            ? const Icon(Icons.assignment_outlined)
            : const Icon(
                Icons.add_circle_rounded,
                size: 32,
                color: KColors.primary,
              ),
        label: KaajLocalizations.text(
          context,
          isWorker ? 'আমার কাজ' : 'পোস্ট করুন',
        ),
      ),
      NavigationDestination(
        icon: const Icon(Icons.chat_bubble_outline),
        label: KaajLocalizations.text(context, 'বার্তা'),
      ),
      NavigationDestination(
        icon: const Icon(Icons.person_outline),
        label: KaajLocalizations.text(context, 'প্রোফাইল'),
      ),
    ],
  );
}

String _banglaNumber(int value) => value.toString().replaceAllMapped(
  RegExp(r'\d'),
  (match) => '০১২৩৪৫৬৭৮৯'[int.parse(match.group(0)!)],
);

/// What a screen reader says for the bell.
String bellSemanticsLabel(BuildContext context, int unread) {
  final title = KaajLocalizations.text(context, 'নোটিফিকেশন');
  if (unread <= 0) return title;
  return KaajLocalizations.isEnglish(context)
      ? '$title, $unread unread'
      : '$title, ${_banglaNumber(unread)}টি অপঠিত';
}
