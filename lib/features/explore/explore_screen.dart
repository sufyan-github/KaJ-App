import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/features/feature_gate.dart';
import '../../core/features/feature_switches.dart';
import '../../core/localization/kaaj_localizations.dart';
import '../../core/theme/app_theme.dart';
import '../../core/widgets/k_localized_text.dart';
import '../business/presentation/business_explore.dart';
import '../community/presentation/community_explore.dart';
import '../ideas/presentation/ideas_explore.dart';
import '../jobs/presentation/screens/jobs_screens.dart';
import '../learning/presentation/learn_explore.dart';
import '../onboarding/domain/onboarding_state.dart';
import '../profile/presentation/controllers/me_provider.dart';
import 'people_explore.dart';

/// The kinds of things Explore can show. More (people, experts, ideas,
/// businesses, events) are added as those domains arrive.
enum ExploreSection {
  work,
  learn,
  people,
  business,
  ideas,
  community;

  /// The switch this section belongs to. People lists mentors, so it goes
  /// with Learn.
  AppFeature? get feature => switch (this) {
    learn || people => AppFeature.learn,
    business => AppFeature.business,
    community => AppFeature.community,
    work || ideas => null,
  };

  static ExploreSection parse(String? value) => ExploreSection.values
      .firstWhere((item) => item.name == value, orElse: () => work);
}

/// One place to discover everything: a search box over chips for each kind
/// of opportunity. Replaces the old Search tab.
class ExploreScreen extends ConsumerStatefulWidget {
  const ExploreScreen({this.initial = ExploreSection.work, super.key});

  final ExploreSection initial;

  @override
  ConsumerState<ExploreScreen> createState() => _ExploreScreenState();
}

class _ExploreScreenState extends ConsumerState<ExploreScreen> {
  late ExploreSection _section = widget.initial;
  final _search = TextEditingController();
  String _query = '';

  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final isWorker = ref.watch(meRoleProvider) == KaajRole.worker;
    bool open(ExploreSection section) =>
        section.feature == null || ref.featureOn(section.feature!);
    // An old link to a section that is off lands on Work.
    final current = open(_section) ? _section : ExploreSection.work;
    return Scaffold(
      appBar: AppBar(
        title: const KLocalizedText('খুঁজুন ও জানুন'),
        bottom: PreferredSize(
          preferredSize: const Size.fromHeight(64),
          child: Padding(
            padding: const EdgeInsets.fromLTRB(
              KSpacing.md,
              0,
              KSpacing.md,
              KSpacing.sm,
            ),
            child: Column(
              children: [
                TextField(
                  key: const ValueKey('explore-search'),
                  controller: _search,
                  textInputAction: TextInputAction.search,
                  decoration: InputDecoration(
                    hintText: KaajLocalizations.text(
                      context,
                      'কাজ, দক্ষতা, কোর্স বা এলাকা লিখুন',
                    ),
                    prefixIcon: const Icon(Icons.search),
                    suffixIcon: _query.isEmpty
                        ? null
                        : IconButton(
                            tooltip: KaajLocalizations.text(
                              context,
                              'খোঁজা মুছুন',
                            ),
                            onPressed: () => setState(() {
                              _search.clear();
                              _query = '';
                            }),
                            icon: const Icon(Icons.close),
                          ),
                  ),
                  onChanged: (value) => setState(() => _query = value),
                ),
              ],
            ),
          ),
        ),
      ),
      body: Column(
        children: [
          // Wraps onto a second line on narrow phones, so every section
          // (Community too) is in sight.
          Padding(
            padding: const EdgeInsets.fromLTRB(
              KSpacing.md,
              KSpacing.sm,
              KSpacing.md,
              0,
            ),
            child: Wrap(
              key: const ValueKey('explore-sections'),
              runSpacing: KSpacing.xs,
              children: [
                _SectionChip(
                  key: const ValueKey('explore-work'),
                  icon: Icons.work_outline,
                  label: 'কাজের সুযোগ',
                  selected: current == ExploreSection.work,
                  onSelected: () =>
                      setState(() => _section = ExploreSection.work),
                ),
                if (open(ExploreSection.people))
                  _SectionChip(
                    key: const ValueKey('explore-people'),
                    icon: Icons.groups_outlined,
                    label: 'মানুষ',
                    selected: current == ExploreSection.people,
                    onSelected: () =>
                        setState(() => _section = ExploreSection.people),
                  ),
                if (open(ExploreSection.learn))
                  _SectionChip(
                    key: const ValueKey('explore-learn'),
                    icon: Icons.school_outlined,
                    label: 'শেখা',
                    selected: current == ExploreSection.learn,
                    onSelected: () =>
                        setState(() => _section = ExploreSection.learn),
                  ),
                for (final (section, icon, label) in const [
                  (
                    ExploreSection.business,
                    Icons.storefront_outlined,
                    'ব্যবসা-বাণিজ্য',
                  ),
                  (ExploreSection.ideas, Icons.lightbulb_outline, 'আইডিয়া'),
                  (
                    ExploreSection.community,
                    Icons.diversity_3_outlined,
                    'কমিউনিটি',
                  ),
                ])
                  if (open(section))
                    _SectionChip(
                      key: ValueKey('explore-${section.name}'),
                      icon: icon,
                      label: label,
                      selected: current == section,
                      onSelected: () => setState(() => _section = section),
                    ),
              ],
            ),
          ),
          Expanded(
            child: switch (current) {
              // Work is what the old Search tab showed: open jobs for a worker,
              // workers to book for a client.
              ExploreSection.work =>
                isWorker
                    ? JobFeedScreen(embedded: true, searchQuery: _query)
                    : WorkerDirectoryScreen(
                        embedded: true,
                        searchQuery: _query,
                      ),
              // Learning with a mentor, then online courses.
              ExploreSection.learn => LearnExploreBody(searchQuery: _query),
              ExploreSection.people => PeopleExploreBody(searchQuery: _query),
              ExploreSection.business => BusinessExploreBody(
                searchQuery: _query,
              ),
              ExploreSection.ideas => IdeasExploreBody(searchQuery: _query),
              ExploreSection.community => CommunityExploreBody(
                searchQuery: _query,
              ),
            },
          ),
        ],
      ),
    );
  }
}

class _SectionChip extends StatelessWidget {
  const _SectionChip({
    required this.icon,
    required this.label,
    required this.selected,
    required this.onSelected,
    super.key,
  });

  final IconData icon;
  final String label;
  final bool selected;
  final VoidCallback onSelected;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(right: KSpacing.sm),
    child: ChoiceChip(
      avatar: Icon(
        icon,
        size: 18,
        color: selected ? KColors.onPrimary : KColors.primary,
      ),
      label: KLocalizedText(label),
      selected: selected,
      onSelected: (_) => onSelected(),
    ),
  );
}
