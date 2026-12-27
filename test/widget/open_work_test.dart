// Online, part-time and project work: the form, the card, applying and the
// filters.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:kaaj/core/widgets/k_text_field.dart';
import 'package:kaaj/features/catalog/domain/entities/catalog_category.dart';
import 'package:kaaj/features/catalog/presentation/controllers/catalog_providers.dart';
import 'package:kaaj/features/jobs/presentation/screens/jobs_screens.dart';
import 'package:kaaj/features/onboarding/domain/onboarding_state.dart';

import '../support/fake_api.dart';
import '../support/pump_app.dart';

const _category = CatalogCategory(
  id: 'web',
  slug: 'web-app',
  nameEn: 'Web and apps',
  nameBn: 'ওয়েব ও অ্যাপ',
  sortOrder: 1,
  icon: 'web',
);

Map<String, dynamic> _job(String id, Map<String, dynamic> extra) => {
  'id': id,
  'title': 'Job $id',
  'description': 'Something that needs to be done well.',
  'status': 'APPLICATIONS_OPEN',
  'category': {'id': 'web', 'name_bn': 'ওয়েব', 'name_en': 'Web'},
  'location': {'name_bn': 'কাজলা', 'name_en': 'Kazla'},
  'budget_min_poisha': '500000',
  'budget_max_poisha': '500000',
  'skills': <Object>[],
  ...extra,
};

void main() {
  final catalog = [
    categoryTreeProvider.overrideWith((ref) async => const [_category]),
    catalogSkillsProvider.overrideWith((ref) async => []),
  ];

  Future<void> openForm(
    WidgetTester tester,
    FakeApi api, {
    Locale locale = const Locale('en'),
    Size size = const Size(400, 1800),
  }) =>
      pumpRouted(
        tester,
        api: api,
        locale: locale,
        size: size,
        home: Builder(
          builder: (context) => Scaffold(
            body: TextButton(
              onPressed: () => Navigator.of(context).push(
                MaterialPageRoute<void>(
                  builder: (_) =>
                      const CreateJobScreen(initialCategoryId: 'web'),
                ),
              ),
              child: const Text('open'),
            ),
          ),
        ),
        overrides: [...catalog, meAs(KaajRole.customer)],
      ).then((_) async {
        await tester.tap(find.text('open'));
        await tester.pumpAndSettle();
      });

  FakeApi postApi({bool waits = false}) => FakeApi()
    ..on('POST /jobs', FakeResponse.data({'id': 'new'}, status: 201))
    ..on(
      'POST /jobs/new/publish',
      FakeResponse.data({
        'id': 'new',
        'approval_requested_at': waits ? '2026-12-25T10:00:00Z' : null,
      }, status: 201),
    );

  Future<Map<String, dynamic>> post(WidgetTester tester, FakeApi api) async {
    final fields = tester
        .widgetList<KTextField>(find.byType(KTextField))
        .toList();
    fields[0].controller!.text = 'Fix the website menu';
    fields[1].controller!.text = 'The menu does not open on a phone.';
    fields[2].controller!.text = '1500';
    await tester.tap(find.text('Publish'));
    await tester.pumpAndSettle();
    return Map<String, dynamic>.from(
      api.called('POST /jobs').single.data! as Map,
    );
  }

  testWidgets('online work asks for a deadline and no place', (tester) async {
    final api = postApi();
    await openForm(tester, api);
    expect(find.byKey(const ValueKey('job-area')), findsOneWidget);
    await tester.tap(find.text('Online'));
    await tester.pumpAndSettle();
    expect(find.byKey(const ValueKey('job-area')), findsNothing);
    expect(find.byKey(const ValueKey('due-on')), findsOneWidget);
    expect(find.text('Pin the work site'), findsNothing);
    await tester.tap(find.text('Project'));
    await tester.tap(find.byKey(const ValueKey('student-friendly')));
    await tester.pumpAndSettle();

    final sent = await post(tester, api);
    expect(sent, containsPair('workArrangement', 'REMOTE'));
    expect(sent, containsPair('jobType', 'PROJECT'));
    expect(sent, containsPair('studentFriendly', true));
    expect(DateTime.parse(sent['dueAt'] as String).toLocal().hour, 23);
    for (final key in ['startsAt', 'endsAt', 'daysPerWeek', 'lat']) {
      expect(sent, isNot(contains(key)), reason: key);
    }
  });

  testWidgets('part-time work asks how much a week', (tester) async {
    final api = postApi();
    await openForm(tester, api);
    await tester.tap(find.text('Part-time'));
    await tester.pumpAndSettle();
    expect(find.text('Pay a month (taka)'), findsWidgets);
    final sent = await post(tester, api);
    expect(sent, containsPair('jobType', 'MONTHLY_PART_TIME'));
    expect(sent, containsPair('paymentModel', 'MONTHLY'));
    expect(sent, containsPair('daysPerWeek', 3));
    expect(sent, containsPair('hoursPerDay', 2));
    expect(sent['beginsAt'], isNotNull);
    for (final key in ['startsAt', 'endsAt', 'dueAt', 'studentFriendly']) {
      expect(sent, isNot(contains(key)), reason: key);
    }
  });

  testWidgets('work at a place still has its day and hours', (tester) async {
    final api = postApi();
    await openForm(tester, api);
    final sent = await post(tester, api);
    expect(sent, containsPair('jobType', 'ONE_TIME'));
    expect(sent['startsAt'], isNotNull);
    expect(sent['endsAt'], isNotNull);
    expect(sent, isNot(contains('dueAt')));
  });

  testWidgets('says when a post waits for the KAAJ team', (tester) async {
    final api = postApi(waits: true)
      ..on(
        'GET /me/work',
        FakeResponse.data({
          'items': [
            {
              'state': 'CHECKING',
              'jobId': 'new',
              'jobTitle': 'Shop website',
              'startsAt': '2026-12-30T04:00:00Z',
            },
          ],
        }),
      );
    await openForm(tester, api);
    await post(tester, api);
    expect(find.text('KAAJ is reading your post'), findsOneWidget);
  });

  testWidgets('the form fits a small phone at large text in Bangla', (
    tester,
  ) async {
    tester.platformDispatcher.textScaleFactorTestValue = 2;
    addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
    await openForm(
      tester,
      postApi(),
      locale: const Locale('bn'),
      size: const Size(320, 5000),
    );
    await tester.tap(find.text('পার্ট-টাইম'));
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
  });

  FakeApi feedApi() => FakeApi()
    ..on(
      'GET /jobs',
      FakeResponse.data({
        'items': [
          _job('a', {
            'job_type': 'MONTHLY_PART_TIME',
            'payment_model': 'MONTHLY',
            'work_arrangement': 'REMOTE',
            'days_per_week': 3,
            'hours_per_day': 2,
            'student_friendly': true,
          }),
        ],
      }),
    )
    ..on(
      'GET /verification-requests/application-eligibility',
      FakeResponse.data({'canApply': true, 'identityStatus': 'APPROVED'}),
    )
    ..on('POST /jobs/a/applications', FakeResponse.data({'id': 'x'}));

  Future<GoRouter> openFeed(WidgetTester tester, FakeApi api) => pumpRouted(
    tester,
    api: api,
    home: const JobFeedScreen(),
    overrides: [...catalog, meAs(KaajRole.worker)],
  );

  testWidgets('a card says how the work goes', (tester) async {
    await openFeed(tester, feedApi());
    expect(find.text('৳5,000 a month'), findsOneWidget);
    expect(find.text('3 days a week, 2 hours a day'), findsOneWidget);
    expect(find.text('Students welcome'), findsOneWidget);
    // Online work has no place to show.
    expect(find.textContaining('Kazla'), findsNothing);
  });

  testWidgets('filters ask the server', (tester) async {
    final api = feedApi();
    await openFeed(tester, api);
    for (final (key, name, value) in const [
      ('students', 'studentFriendly', 'true'),
      ('online', 'workArrangement', 'REMOTE'),
      ('part-time', 'jobType', 'MONTHLY_PART_TIME'),
    ]) {
      final chip = find.byKey(ValueKey('job-filter-$key'));
      await tester.ensureVisible(chip);
      await tester.tap(chip);
      await tester.pumpAndSettle();
      expect(api.called('GET /jobs').last.query[name], value, reason: key);
    }
  });

  testWidgets('applying sends no time', (tester) async {
    final api = feedApi();
    await openFeed(tester, api);
    await tester.tap(find.widgetWithText(FilledButton, "I'll do it"));
    await tester.pumpAndSettle();
    final sent = api.called('POST /jobs/a/applications').single.data! as Map;
    expect(sent.keys, isNot(contains('proposedStartsAt')));
    expect(sent['proposedPricePoisha'], '500000');
  });
}
