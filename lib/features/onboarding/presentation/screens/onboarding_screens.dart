import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../../core/errors/failure_copy.dart';
import '../../../../core/formatting/kaaj_format.dart';
import '../../../../core/localization/kaaj_localizations.dart';
import '../../../../core/permissions/permission_gateway.dart';
import '../../../../core/routing/app_router.dart';
import '../../../../core/routing/leave_screen.dart';
import '../../../../core/theme/app_theme.dart';
import '../../../../core/widgets/k_localized_text.dart';
import '../../../../core/widgets/k_primary_button.dart';
import '../../../auth/presentation/controllers/auth_providers.dart';
import '../../../catalog/domain/entities/catalog_skill.dart';
import '../../../catalog/domain/entities/service_location.dart';
import '../../../catalog/presentation/controllers/catalog_providers.dart';
import '../../../catalog/presentation/widgets/area_picker.dart';
import '../../../jobs/presentation/controllers/jobs_providers.dart';
import '../../../profile/presentation/controllers/me_provider.dart';
import '../../../trust_safety/presentation/trust_safety_providers.dart';
import '../../domain/availability_schedule.dart';
import '../../domain/onboarding_state.dart';
import '../../domain/worker_skill_input.dart';
import '../controllers/onboarding_controller.dart';

class ProfileSetupScreen extends ConsumerStatefulWidget {
  const ProfileSetupScreen({super.key});

  @override
  ConsumerState<ProfileSetupScreen> createState() => _ProfileSetupScreenState();
}

class _ProfileSetupScreenState extends ConsumerState<ProfileSetupScreen> {
  final _formKey = GlobalKey<FormState>();
  late final TextEditingController _name;
  bool _saving = false;

  @override
  void initState() {
    super.initState();
    _name = TextEditingController(
      text: ref.read(onboardingControllerProvider).displayName,
    );
  }

  @override
  void dispose() {
    _name.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!_formKey.currentState!.validate()) return;
    setState(() => _saving = true);
    try {
      await ref
          .read(onboardingControllerProvider.notifier)
          .saveProfile(_name.text);
      if (mounted) context.go(AppRoutes.onboardingRole);
    } catch (_) {
      if (mounted) _showError(context);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) => _OnboardingScaffold(
    step: 1,
    title: 'আপনার পরিচয় তৈরি করুন',
    subtitle: 'কাজের মানুষ ও গ্রাহকেরা এই নামটি দেখতে পাবেন।',
    child: Form(
      key: _formKey,
      child: Column(
        children: [
          TextFormField(
            controller: _name,
            textInputAction: TextInputAction.done,
            decoration: InputDecoration(
              labelText: KaajLocalizations.text(context, 'আপনার নাম'),
            ),
            validator: (value) => (value?.trim().length ?? 0) < 2
                ? 'কমপক্ষে ২ অক্ষরের নাম লিখুন'
                : null,
            onFieldSubmitted: (_) => _submit(),
          ),
          const SizedBox(height: KSpacing.lg),
          KPrimaryButton(
            label: 'এগিয়ে যান',
            isLoading: _saving,
            onPressed: _submit,
          ),
        ],
      ),
    ),
  );
}

class RoleSelectionScreen extends ConsumerWidget {
  const RoleSelectionScreen({super.key});

  Future<void> _select(
    BuildContext context,
    WidgetRef ref,
    KaajRole role,
  ) async {
    try {
      await ref.read(onboardingControllerProvider.notifier).selectRole(role);
      if (context.mounted) context.go(AppRoutes.onboardingLocation);
    } catch (_) {
      if (context.mounted) _showError(context);
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) => _OnboardingScaffold(
    step: 2,
    title: 'আপনি কী করতে চান?',
    subtitle: 'একই অ্যাকাউন্টে পরে দুই ভূমিকাই ব্যবহার করা যাবে।',
    child: Column(
      children: [
        _ChoiceCard(
          icon: Icons.search,
          title: 'কাজের লোক খুঁজব',
          body: 'কাজ পোস্ট করে কাছের দক্ষ মানুষ খুঁজুন।',
          onTap: () => _select(context, ref, KaajRole.customer),
        ),
        const SizedBox(height: KSpacing.md),
        _ChoiceCard(
          icon: Icons.handyman_outlined,
          title: 'কাজ খুঁজব',
          body: 'নিজের দক্ষতা ও সময় অনুযায়ী কাজ পান।',
          onTap: () => _select(context, ref, KaajRole.worker),
        ),
      ],
    ),
  );
}

class LocationSelectionScreen extends ConsumerStatefulWidget {
  const LocationSelectionScreen({super.key});

  @override
  ConsumerState<LocationSelectionScreen> createState() =>
      _LocationSelectionScreenState();
}

class _LocationSelectionScreenState
    extends ConsumerState<LocationSelectionScreen> {
  // Restored from the draft: a choice made before the app went to the
  // background must still be the one confirmed.
  late String? _selected = ref.read(onboardingControllerProvider).locationId;
  String? _selectedName;
  bool _saving = false;
  bool _locating = false;

  Future<void> _pick(ServiceLocation place) async {
    final language = Localizations.localeOf(context).languageCode;
    setState(() {
      _selected = place.id;
      _selectedName = place.nameFor(language);
    });
    await ref
        .read(onboardingControllerProvider.notifier)
        .stageLocation(place.id);
  }

  /// Finds the area nearest to where the phone is. The place itself is used
  /// here and forgotten: only the chosen area is kept.
  Future<void> _useCurrentPlace() async {
    setState(() => _locating = true);
    try {
      final permission = await const PermissionGateway().request(
        KPermission.location,
      );
      if (permission != KPermissionStatus.granted) {
        _say('লোকেশন অনুমতি দিন, অথবা নিচের তালিকা থেকে এলাকা বেছে নিন।');
        return;
      }
      final here = await ref.read(locationGatewayProvider).current();
      final areas = await ref
          .read(catalogRepositoryProvider)
          .getLocations(type: ServiceLocationType.area);
      final near = nearestArea(areas, here.latitude, here.longitude);
      if (near == null) {
        _say('আপনার কাছে KAAJ-এর কোনো এলাকা পাইনি। তালিকা থেকে বেছে নিন।');
        return;
      }
      if (mounted) await _pick(near);
    } on Object {
      _say('লোকেশন পাওয়া যায়নি। নিচের তালিকা থেকে এলাকা বেছে নিন।');
    } finally {
      if (mounted) setState(() => _locating = false);
    }
  }

  void _say(String message) {
    if (!mounted) return;
    ScaffoldMessenger.of(context)
      ..hideCurrentSnackBar()
      ..showSnackBar(SnackBar(content: KLocalizedText(message)));
  }

  Future<void> _submit() async {
    if (_selected == null) return;
    setState(() => _saving = true);
    try {
      await ref
          .read(onboardingControllerProvider.notifier)
          .selectLocation(_selected!);
      if (!mounted) return;
      final role = ref.read(onboardingControllerProvider).role;
      context.go(
        role == KaajRole.worker
            ? AppRoutes.onboardingSkills
            : AppRoutes.onboardingTour,
      );
    } catch (_) {
      if (mounted) _showError(context);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return _OnboardingScaffold(
      step: 3,
      title: 'আপনার এলাকা বেছে নিন',
      subtitle: 'এতে কাছাকাছি কাজ ও মানুষ দেখাতে পারব।',
      child: Column(
        children: [
          const SizedBox(height: KSpacing.sm),
          OutlinedButton.icon(
            onPressed: _locating ? null : _useCurrentPlace,
            icon: _locating
                ? const SizedBox.square(
                    dimension: 18,
                    child: CircularProgressIndicator(strokeWidth: 2),
                  )
                : const Icon(Icons.my_location),
            label: const KLocalizedText('আমার বর্তমান অবস্থান ব্যবহার করুন'),
          ),
          const SizedBox(height: KSpacing.md),
          AreaPicker(selectedId: _selected, onSelected: _pick),
          if (_selectedName case final name?) ...[
            const SizedBox(height: KSpacing.sm),
            Text(
              '${KaajLocalizations.text(context, 'বেছে নেওয়া এলাকা')}: $name',
              style: Theme.of(context).textTheme.titleSmall,
            ),
          ],
          const SizedBox(height: KSpacing.md),
          KPrimaryButton(
            label: 'এলাকা নিশ্চিত করুন',
            isLoading: _saving,
            onPressed: _selected == null ? null : _submit,
          ),
        ],
      ),
    );
  }
}

class WorkerSkillsScreen extends ConsumerStatefulWidget {
  const WorkerSkillsScreen({this.isEditing = false, super.key});

  final bool isEditing;

  @override
  ConsumerState<WorkerSkillsScreen> createState() => _WorkerSkillsScreenState();
}

class _WorkerSkillsScreenState extends ConsumerState<WorkerSkillsScreen> {
  final _rate = TextEditingController();

  /// Selected skills in the order they were chosen.
  final List<String> _selected = [];

  /// What the server already holds for each skill. Kept untouched unless the
  /// worker changes the answer, so saving never resets level or years.
  final Map<String, WorkerSkillInput> _saved = {};
  final Map<String, SkillExperience> _answers = {};
  final Map<String, bool> _training = {};
  bool _loading = true;
  bool _loadFailed = false;
  bool _saving = false;

  @override
  void initState() {
    super.initState();
    _preload();
  }

  void _retryPreload() {
    setState(() {
      _loading = true;
      _loadFailed = false;
    });
    _preload();
  }

  Future<void> _preload() async {
    try {
      final existing = await ref
          .read(onboardingControllerProvider.notifier)
          .loadWorkerSkills();
      if (!mounted) return;
      final local = ref.read(onboardingControllerProvider).skillIds;
      setState(() {
        _saved
          ..clear()
          ..addEntries(existing.map((item) => MapEntry(item.skillId, item)));
        _selected
          ..clear()
          ..addAll(existing.map((item) => item.skillId));
        for (final id in local) {
          if (!_selected.contains(id) && _selected.length < 8) {
            _selected.add(id);
          }
        }
      });
    } on Object {
      if (mounted) setState(() => _loadFailed = true);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  void dispose() {
    _rate.dispose();
    super.dispose();
  }

  SkillExperience? _experienceFor(String skillId) =>
      _answers[skillId] ?? _saved[skillId]?.experience;

  bool _trainingFor(String skillId) =>
      _training[skillId] ?? _saved[skillId]?.hasPriorTraining ?? false;

  WorkerSkillInput _inputFor(String skillId) {
    final saved = _saved[skillId];
    final answer = _answers[skillId];
    final training = _trainingFor(skillId);
    if (saved != null && answer == null) {
      return saved.copyWith(hasPriorTraining: training);
    }
    return WorkerSkillInput.fromExperience(
      skillId,
      answer ?? SkillExperience.never,
      hasPriorTraining: training,
    );
  }

  Future<void> _submit() async {
    setState(() => _saving = true);
    try {
      final taka = int.tryParse(_rate.text.trim());
      await ref
          .read(onboardingControllerProvider.notifier)
          .saveWorkerSetup(
            _selected.map(_inputFor).toList(growable: false),
            hourlyRatePoisha: taka == null ? null : taka * 100,
          );
      if (mounted) {
        context.go(
          widget.isEditing ? AppRoutes.home : AppRoutes.onboardingAvailability,
        );
      }
    } catch (_) {
      if (mounted) _showError(context);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final skills = ref.watch(catalogSkillsProvider);
    final language = Localizations.localeOf(context).languageCode;
    return _OnboardingScaffold(
      step: 4,
      title: 'আপনার দক্ষতা যোগ করুন (ঐচ্ছিক)',
      subtitle:
          'চাইলে সর্বোচ্চ ৮টি দক্ষতা বেছে নিন। দক্ষতা ও পারিশ্রমিক পরে যোগ বা পরিবর্তন করা যাবে।',
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (_loading)
            const Center(child: CircularProgressIndicator())
          else if (_loadFailed) ...[
            const KLocalizedText(
              'আপনার আগের দক্ষতা লোড করা যায়নি। আবার চেষ্টা করুন।',
            ),
            TextButton(
              onPressed: _retryPreload,
              child: const KLocalizedText('আবার চেষ্টা করুন'),
            ),
          ] else
            skills.when(
              loading: () => const Center(child: CircularProgressIndicator()),
              error: (error, _) => Text(
                failureText(context, error, 'দক্ষতার তালিকা লোড করা যায়নি।'),
              ),
              data: (items) => Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Wrap(
                    spacing: KSpacing.sm,
                    runSpacing: KSpacing.sm,
                    children: items.map(_skillChip).toList(growable: false),
                  ),
                  if (_selected.length >= 8) ...[
                    const SizedBox(height: KSpacing.sm),
                    const KLocalizedText(
                      'আপনি সর্বোচ্চ ৮টি দক্ষতা বেছে নিয়েছেন।',
                    ),
                  ],
                  for (final id in _selected)
                    if (items.where((item) => item.id == id).firstOrNull
                        case final skill?)
                      _ExperienceCard(
                        key: ValueKey('experience-$id'),
                        name: skill.nameFor(language),
                        experience: _experienceFor(id),
                        hasTraining: _trainingFor(id),
                        onExperience: (value) =>
                            setState(() => _answers[id] = value),
                        onTraining: (value) =>
                            setState(() => _training[id] = value),
                      ),
                ],
              ),
            ),
          const SizedBox(height: KSpacing.lg),
          TextField(
            controller: _rate,
            keyboardType: TextInputType.number,
            decoration: InputDecoration(
              labelText: KaajLocalizations.text(
                context,
                'ঘণ্টাপ্রতি পারিশ্রমিক (টাকা, ঐচ্ছিক)',
              ),
            ),
          ),
          const SizedBox(height: KSpacing.lg),
          KPrimaryButton(
            label: _selected.isEmpty ? 'এখন বাদ দিন' : 'দক্ষতা সংরক্ষণ করুন',
            isLoading: _saving,
            onPressed: _loading || _loadFailed ? null : _submit,
          ),
        ],
      ),
    );
  }

  Widget _skillChip(CatalogSkill skill) {
    final selected = _selected.contains(skill.id);
    return FilterChip(
      label: KLocalizedText(
        skill.nameFor(Localizations.localeOf(context).languageCode),
      ),
      selected: selected,
      onSelected: (value) {
        if (value && _selected.length >= 8) return;
        setState(
          () => value ? _selected.add(skill.id) : _selected.remove(skill.id),
        );
      },
    );
  }
}

const _experienceLabels = <SkillExperience, String>{
  SkillExperience.never: 'কখনো করিনি',
  SkillExperience.aLittle: 'অল্প (১ বছরের কম)',
  SkillExperience.regularly: 'নিয়মিত (১–৩ বছর)',
  SkillExperience.expert: 'দক্ষ (৩+ বছর)',
};

class _ExperienceCard extends StatelessWidget {
  const _ExperienceCard({
    required this.name,
    required this.experience,
    required this.hasTraining,
    required this.onExperience,
    required this.onTraining,
    super.key,
  });

  final SkillExperience? experience;
  final bool hasTraining;
  final String name;
  final ValueChanged<SkillExperience> onExperience;
  final ValueChanged<bool> onTraining;

  @override
  Widget build(BuildContext context) => Card(
    margin: const EdgeInsets.only(top: KSpacing.md),
    child: Padding(
      padding: const EdgeInsets.all(KSpacing.md),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(name, style: Theme.of(context).textTheme.titleMedium),
          const SizedBox(height: KSpacing.xs),
          const KLocalizedText('এই কাজে আপনার অভিজ্ঞতা কতটা?'),
          const SizedBox(height: KSpacing.xs),
          Wrap(
            spacing: KSpacing.xs,
            runSpacing: KSpacing.xs,
            children: [
              for (final entry in _experienceLabels.entries)
                ChoiceChip(
                  label: KLocalizedText(entry.value),
                  selected: experience == entry.key,
                  onSelected: (_) => onExperience(entry.key),
                ),
            ],
          ),
          const SizedBox(height: KSpacing.sm),
          const KLocalizedText('কোনো প্রশিক্ষণ বা সার্টিফিকেট আছে?'),
          const SizedBox(height: KSpacing.xs),
          Wrap(
            spacing: KSpacing.xs,
            children: [
              ChoiceChip(
                label: const KLocalizedText('হ্যাঁ'),
                selected: hasTraining,
                onSelected: (_) => onTraining(true),
              ),
              ChoiceChip(
                label: const KLocalizedText('না'),
                selected: !hasTraining,
                onSelected: (_) => onTraining(false),
              ),
            ],
          ),
        ],
      ),
    ),
  );
}

class AvailabilitySetupScreen extends ConsumerStatefulWidget {
  const AvailabilitySetupScreen({this.isEditing = false, super.key});

  final bool isEditing;

  @override
  ConsumerState<AvailabilitySetupScreen> createState() =>
      _AvailabilitySetupScreenState();
}

class _AvailabilitySetupScreenState
    extends ConsumerState<AvailabilitySetupScreen> {
  final Set<int> _days = {};
  final List<AvailabilityRule> _rules = [];
  late TimeOfDay _startTime;
  late TimeOfDay _endTime;
  bool _editorDirty = false;
  bool _loading = false;
  bool _loadFailed = false;
  bool _saving = false;
  static const _names = [
    'রবি',
    'সোম',
    'মঙ্গল',
    'বুধ',
    'বৃহস্পতি',
    'শুক্র',
    'শনি',
  ];

  @override
  void initState() {
    super.initState();
    final saved = ref.read(onboardingControllerProvider).availableDays;
    final state = ref.read(onboardingControllerProvider);
    _days.addAll(saved.isEmpty ? {5, 6} : saved);
    _startTime = _parseTime(state.availableStartTime);
    _endTime = _parseTime(state.availableEndTime);
    _rules.addAll(
      _days.map(
        (day) => AvailabilityRule(
          dayOfWeek: day,
          startTime: _apiTime(_startTime),
          endTime: _apiTime(_endTime),
        ),
      ),
    );
    if (widget.isEditing) {
      _loading = true;
      Future<void>.microtask(_loadSavedAvailability);
    }
  }

  Future<void> _loadSavedAvailability() async {
    try {
      final schedule = await ref
          .read(onboardingRepositoryProvider)
          .getAvailability();
      if (!mounted) return;
      setState(() {
        _rules
          ..clear()
          ..addAll(schedule.rules);
        _days
          ..clear()
          ..addAll(schedule.rules.map((rule) => rule.dayOfWeek));
        if (schedule.rules.isNotEmpty) {
          _startTime = _parseTime(schedule.rules.first.startTime);
          _endTime = _parseTime(schedule.rules.first.endTime);
        }
        _loading = false;
        _loadFailed = false;
        _editorDirty = false;
      });
    } on Object {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _loadFailed = true;
      });
    }
  }

  Future<void> _submit() async {
    if (_editorDirty) _replaceSelectedRules();
    if (_rules.isEmpty) return;
    setState(() => _saving = true);
    try {
      await ref
          .read(onboardingControllerProvider.notifier)
          .saveAvailabilityRules(_rules);
      ref.invalidate(jobFeedProvider);
      if (mounted) {
        if (widget.isEditing) {
          context.leaveScreen(AppRoutes.home);
        } else {
          context.go(AppRoutes.onboardingTour);
        }
      }
    } catch (_) {
      if (mounted) _showError(context);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) => _OnboardingScaffold(
    step: 5,
    standaloneTitle: widget.isEditing ? 'ডিফল্ট কাজের সময়' : null,
    title: widget.isEditing ? 'ডিফল্ট কাজের সময়' : 'কখন কাজ করতে পারবেন?',
    subtitle: widget.isEditing
        ? 'এটি আপনার অ্যাকাউন্টের সাধারণ সময়। পোস্ট করা প্রতিটি কাজের তারিখ ও সময় আলাদা থাকবে।'
        : 'দিন ও সময় বেছে দিন। এই সময়গুলো গ্রাহকেরা বুকিংয়ের আগে দেখতে পারবেন।',
    child: _loading
        ? const Padding(
            padding: EdgeInsets.all(KSpacing.xl),
            child: Center(child: CircularProgressIndicator()),
          )
        : _loadFailed
        ? Center(
            child: Column(
              children: [
                const KLocalizedText('সংরক্ষিত সময় লোড করা যায়নি।'),
                const SizedBox(height: KSpacing.md),
                FilledButton(
                  onPressed: () {
                    setState(() {
                      _loading = true;
                      _loadFailed = false;
                    });
                    _loadSavedAvailability();
                  },
                  child: const KLocalizedText('আবার চেষ্টা করুন'),
                ),
              ],
            ),
          )
        : Column(
            children: [
              if (_rules.isNotEmpty) ...[
                Align(
                  alignment: Alignment.centerLeft,
                  child: KLocalizedText(
                    'বর্তমানে সংরক্ষিত',
                    style: Theme.of(context).textTheme.titleMedium,
                  ),
                ),
                const SizedBox(height: KSpacing.sm),
                ..._rules.asMap().entries.map(
                  (entry) => Card(
                    margin: const EdgeInsets.only(bottom: KSpacing.xs),
                    child: ListTile(
                      dense: true,
                      leading: const Icon(Icons.schedule_outlined),
                      title: Text(
                        '${KaajLocalizations.text(context, _names[entry.value.dayOfWeek])} · ${_displayApiTime(context, entry.value.startTime)} – ${_displayApiTime(context, entry.value.endTime)}',
                      ),
                      trailing: IconButton(
                        tooltip: KaajLocalizations.text(
                          context,
                          'এই সময় মুছুন',
                        ),
                        onPressed: () => setState(() {
                          _rules.removeAt(entry.key);
                          _days
                            ..clear()
                            ..addAll(_rules.map((rule) => rule.dayOfWeek));
                        }),
                        icon: const Icon(Icons.delete_outline),
                      ),
                    ),
                  ),
                ),
                const SizedBox(height: KSpacing.md),
              ],
              Align(
                alignment: Alignment.centerLeft,
                child: KLocalizedText(
                  'দিন ও সময় যোগ/বদল করুন',
                  style: Theme.of(context).textTheme.titleMedium,
                ),
              ),
              const SizedBox(height: KSpacing.sm),
              Wrap(
                spacing: KSpacing.sm,
                children: List.generate(
                  7,
                  (day) => FilterChip(
                    label: KLocalizedText(_names[day]),
                    selected: _days.contains(day),
                    onSelected: (value) => setState(() {
                      value ? _days.add(day) : _days.remove(day);
                      _editorDirty = true;
                    }),
                  ),
                ),
              ),
              const SizedBox(height: KSpacing.md),
              Row(
                children: [
                  Expanded(
                    child: _TimePickerCard(
                      label: 'শুরুর সময়',
                      value: _startTime,
                      onTap: () => _pickTime(isStart: true),
                    ),
                  ),
                  const SizedBox(width: KSpacing.sm),
                  Expanded(
                    child: _TimePickerCard(
                      label: 'শেষের সময়',
                      value: _endTime,
                      onTap: () => _pickTime(isStart: false),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: KSpacing.sm),
              Wrap(
                spacing: KSpacing.sm,
                children: [
                  ActionChip(
                    label: const KLocalizedText('সকাল ৮টা–১২টা'),
                    onPressed: () => _setTimeRange(8, 12),
                  ),
                  ActionChip(
                    label: const KLocalizedText('দুপুর ১২টা–৫টা'),
                    onPressed: () => _setTimeRange(12, 17),
                  ),
                  ActionChip(
                    label: const KLocalizedText('সন্ধ্যা ৬টা–১০টা'),
                    onPressed: () => _setTimeRange(18, 22),
                  ),
                ],
              ),
              const SizedBox(height: KSpacing.md),
              Row(
                children: [
                  Expanded(
                    child: OutlinedButton(
                      onPressed: () => setState(() {
                        _days
                          ..clear()
                          ..addAll({0, 1, 2, 3, 4});
                        _editorDirty = true;
                      }),
                      child: const KLocalizedText('রবি–বৃহস্পতি'),
                    ),
                  ),
                  const SizedBox(width: KSpacing.sm),
                  Expanded(
                    child: OutlinedButton(
                      onPressed: () => setState(() {
                        _days
                          ..clear()
                          ..addAll({5, 6});
                        _editorDirty = true;
                      }),
                      child: const KLocalizedText('সাপ্তাহিক ছুটি'),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: KSpacing.md),
              SizedBox(
                width: double.infinity,
                child: OutlinedButton.icon(
                  onPressed:
                      _days.isEmpty ||
                          _minutes(_endTime) <= _minutes(_startTime)
                      ? null
                      : _replaceSelectedRules,
                  icon: const Icon(Icons.playlist_add),
                  label: const KLocalizedText(
                    'নির্বাচিত দিনের সময় যোগ/বদল করুন',
                  ),
                ),
              ),
              const SizedBox(height: KSpacing.lg),
              if (_minutes(_endTime) <= _minutes(_startTime)) ...[
                const KLocalizedText(
                  'শেষের সময় শুরুর সময়ের পরে হতে হবে।',
                  style: TextStyle(color: KColors.danger),
                ),
                const SizedBox(height: KSpacing.sm),
              ],
              KPrimaryButton(
                label: 'সব সময় সংরক্ষণ করুন',
                isLoading: _saving,
                onPressed: _rules.isEmpty && !_editorDirty ? null : _submit,
              ),
            ],
          ),
  );

  Future<void> _pickTime({required bool isStart}) async {
    final selected = await showTimePicker(
      context: context,
      initialTime: isStart ? _startTime : _endTime,
    );
    if (selected == null || !mounted) return;
    setState(() {
      if (isStart) {
        _startTime = selected;
      } else {
        _endTime = selected;
      }
      _editorDirty = true;
    });
  }

  void _setTimeRange(int startHour, int endHour) => setState(() {
    _startTime = TimeOfDay(hour: startHour, minute: 0);
    _endTime = TimeOfDay(hour: endHour, minute: 0);
    _editorDirty = true;
  });

  void _replaceSelectedRules() {
    final selected = Set<int>.from(_days);
    final startTime = _apiTime(_startTime);
    final endTime = _apiTime(_endTime);
    setState(() {
      _rules.removeWhere((rule) => selected.contains(rule.dayOfWeek));
      _rules.addAll(
        selected.map(
          (day) => AvailabilityRule(
            dayOfWeek: day,
            startTime: startTime,
            endTime: endTime,
          ),
        ),
      );
      _rules.sort((left, right) => left.dayOfWeek.compareTo(right.dayOfWeek));
      _editorDirty = false;
    });
  }

  static String _displayApiTime(BuildContext context, String value) =>
      _parseTime(value).format(context);

  static TimeOfDay _parseTime(String value) {
    final parts = value.split(':');
    return TimeOfDay(
      hour: int.tryParse(parts.first) ?? 18,
      minute: parts.length > 1 ? int.tryParse(parts[1]) ?? 0 : 0,
    );
  }

  static String _apiTime(TimeOfDay value) =>
      '${value.hour.toString().padLeft(2, '0')}:${value.minute.toString().padLeft(2, '0')}';

  static int _minutes(TimeOfDay value) => value.hour * 60 + value.minute;
}

class _TimePickerCard extends StatelessWidget {
  const _TimePickerCard({
    required this.label,
    required this.value,
    required this.onTap,
  });

  final String label;
  final VoidCallback onTap;
  final TimeOfDay value;

  @override
  Widget build(BuildContext context) => OutlinedButton(
    onPressed: onTap,
    style: OutlinedButton.styleFrom(
      padding: const EdgeInsets.all(KSpacing.md),
      alignment: Alignment.centerLeft,
    ),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        KLocalizedText(
          label,
          style: Theme.of(
            context,
          ).textTheme.bodySmall?.copyWith(color: KColors.textSecondary),
        ),
        const SizedBox(height: KSpacing.xs),
        Row(
          children: [
            const Icon(Icons.schedule_outlined),
            const SizedBox(width: KSpacing.sm),
            KLocalizedText(
              MaterialLocalizations.of(context).formatTimeOfDay(value),
              style: Theme.of(context).textTheme.titleMedium,
            ),
          ],
        ),
      ],
    ),
  );
}

class OnboardingTourScreen extends ConsumerStatefulWidget {
  const OnboardingTourScreen({super.key});

  @override
  ConsumerState<OnboardingTourScreen> createState() =>
      _OnboardingTourScreenState();
}

class _OnboardingTourScreenState extends ConsumerState<OnboardingTourScreen> {
  final _page = PageController();
  int _index = 0;

  Future<void> _finish() async {
    await ref.read(onboardingControllerProvider.notifier).finish();
    if (!mounted) return;
    ref.read(authControllerProvider.notifier).onboardingFinished();
    // Home reads the role and area from the server, which onboarding just
    // changed.
    refreshMe(ref);
    context.go(AppRoutes.home);
  }

  @override
  void dispose() {
    _page.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    // The first page speaks to the role just chosen: a client is not told
    // to "find nearby work".
    final isWorker =
        ref.read(onboardingControllerProvider).role == KaajRole.worker;
    final cards = [
      isWorker
          ? (
              Icons.manage_search,
              'কাছের কাজ খুঁজুন',
              'দক্ষতা, এলাকা ও সময় অনুযায়ী কাজ দেখুন।',
            )
          : (
              Icons.post_add_rounded,
              'কাজ পোস্ট করুন বা কর্মী খুঁজুন',
              'কাজের বিবরণ দিন, আবেদন দেখুন বা কাছের দক্ষ কর্মী বুক করুন।',
            ),
      (
        Icons.verified_user_outlined,
        'বিশ্বাসের তথ্য দেখুন',
        'ফোন যাচাই ও কাজের ইতিহাস দেখে সিদ্ধান্ত নিন।',
      ),
      (
        Icons.rate_review_outlined,
        'কাজ শেষে মতামত দিন',
        'দুই পক্ষের সৎ মতামত নিরাপদ কমিউনিটি গড়ে।',
      ),
    ];
    return Scaffold(
      body: SafeArea(
        child: Column(
          children: [
            Align(
              alignment: Alignment.centerRight,
              child: TextButton(
                onPressed: _finish,
                child: const KLocalizedText('এড়িয়ে যান'),
              ),
            ),
            Expanded(
              child: PageView.builder(
                controller: _page,
                itemCount: cards.length,
                onPageChanged: (value) => setState(() => _index = value),
                itemBuilder: (context, index) => Padding(
                  padding: const EdgeInsets.all(KSpacing.xl),
                  child: Column(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      Icon(cards[index].$1, size: 88, color: KColors.primary),
                      const SizedBox(height: KSpacing.lg),
                      KLocalizedText(
                        cards[index].$2,
                        style: Theme.of(context).textTheme.titleLarge,
                      ),
                      const SizedBox(height: KSpacing.sm),
                      KLocalizedText(
                        cards[index].$3,
                        textAlign: TextAlign.center,
                      ),
                    ],
                  ),
                ),
              ),
            ),
            Padding(
              padding: const EdgeInsets.all(KSpacing.lg),
              child: KPrimaryButton(
                label: _index == cards.length - 1 ? 'শুরু করুন' : 'পরবর্তী',
                onPressed: _index == cards.length - 1
                    ? _finish
                    : () => _page.nextPage(
                        duration: const Duration(milliseconds: 250),
                        curve: Curves.easeOut,
                      ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _OnboardingScaffold extends StatelessWidget {
  const _OnboardingScaffold({
    required this.step,
    required this.title,
    required this.subtitle,
    required this.child,
    this.standaloneTitle,
  });

  final Widget child;
  final int step;
  final String subtitle;
  final String? standaloneTitle;
  final String title;

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(
      title: KLocalizedText(
        // The step number in Bangla digits too, not "ধাপ 1 / ৫".
        standaloneTitle ?? 'ধাপ ${KFormat.count(context, step)} / ৫',
      ),
    ),
    body: SafeArea(
      child: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(
          KSpacing.md,
          KSpacing.sm,
          KSpacing.md,
          KSpacing.xl,
        ),
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 480),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                if (standaloneTitle == null) ...[
                  ClipRRect(
                    borderRadius: BorderRadius.circular(KRadius.pill),
                    child: LinearProgressIndicator(
                      value: step / 5,
                      minHeight: 5,
                    ),
                  ),
                  const SizedBox(height: KSpacing.lg),
                ],
                KLocalizedText(
                  title,
                  style: Theme.of(context).textTheme.titleLarge,
                ),
                const SizedBox(height: KSpacing.sm),
                KLocalizedText(subtitle),
                const SizedBox(height: KSpacing.lg),
                child,
              ],
            ),
          ),
        ),
      ),
    ),
  );
}

class _ChoiceCard extends StatelessWidget {
  const _ChoiceCard({
    required this.icon,
    required this.title,
    required this.body,
    required this.onTap,
  });
  final String body;
  final IconData icon;
  final VoidCallback onTap;
  final String title;

  @override
  Widget build(BuildContext context) => Card(
    child: InkWell(
      borderRadius: BorderRadius.circular(12),
      onTap: onTap,
      child: Padding(
        padding: const EdgeInsets.all(KSpacing.lg),
        child: Row(
          children: [
            Container(
              width: 48,
              height: 48,
              decoration: const BoxDecoration(
                color: KColors.surfaceAlt,
                shape: BoxShape.circle,
              ),
              child: Icon(icon, size: 24, color: KColors.primary),
            ),
            const SizedBox(width: KSpacing.md),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  KLocalizedText(
                    title,
                    style: Theme.of(context).textTheme.titleMedium,
                  ),
                  KLocalizedText(body),
                ],
              ),
            ),
            const Icon(Icons.chevron_right),
          ],
        ),
      ),
    ),
  );
}

void _showError(BuildContext context) {
  ScaffoldMessenger.of(context).showSnackBar(
    const SnackBar(
      content: KLocalizedText('সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।'),
    ),
  );
}
