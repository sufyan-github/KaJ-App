import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:kaaj/core/theme/app_theme.dart';
import 'package:kaaj/core/widgets/while_open.dart';
import 'package:kaaj/features/catalog/domain/entities/service_location.dart';
import 'package:kaaj/features/jobs/domain/job_models.dart';
import 'package:kaaj/features/jobs/presentation/widgets/job_timing_view.dart';
import 'package:kaaj/l10n/generated/app_localizations.dart';

ServiceLocation _area(String id, double lat, double lng) => ServiceLocation(
  id: id,
  type: ServiceLocationType.area,
  nameEn: id,
  nameBn: id,
  latitude: lat,
  longitude: lng,
);

AssignmentSummary _booking(Map<String, dynamic> extra) =>
    AssignmentSummary.fromJson({'id': 'a', 'title': 'Work', ...extra});

Widget wrapApp(Widget child) => MaterialApp(
  theme: buildAppTheme(),
  localizationsDelegates: AppLocalizations.localizationsDelegates,
  supportedLocales: AppLocalizations.supportedLocales,
  locale: const Locale('en'),
  home: Scaffold(body: child),
);

void main() {
  test('the current place becomes the nearest area, or none far away', () {
    final areas = [
      _area('Kajla', 24.3636, 88.6241),
      _area('Shaheb Bazar', 24.3660, 88.6000),
    ];
    expect(nearestArea(areas, 24.3640, 88.6230)?.id, 'Kajla');
    expect(nearestArea(areas, 24.3665, 88.6010)?.id, 'Shaheb Bazar');
    // Dhaka is not "near" Rajshahi.
    expect(nearestArea(areas, 23.8103, 90.4125), isNull);
    expect(nearestArea(const [], 24.36, 88.62), isNull);
  });

  testWidgets('weekly work says how much, never a clock time', (tester) async {
    late BuildContext context;
    await tester.pumpWidget(
      wrapApp(
        Builder(
          builder: (value) {
            context = value;
            return const SizedBox();
          },
        ),
      ),
    );
    final weekly = _booking({
      'agreedStartsAt': '2026-12-31T06:00:00.000Z',
      'daysPerWeek': 4,
      'hoursPerDay': 2,
    });
    expect(bookingWhen(context, weekly), contains('4 days a week, 2 hours'));
    expect(bookingWhen(context, weekly), isNot(contains('AM')));
    expect(weekly.isOpenWork, isTrue);
    final visit = _booking({
      'agreedStartsAt': '2026-12-31T06:00:00.000Z',
      'agreedEndsAt': '2026-12-31T08:00:00.000Z',
    });
    expect(bookingWhen(context, visit), contains('M'));
    expect(visit.isOpenWork, isFalse);
  });

  testWidgets('a chosen chip has light words on its dark green', (
    tester,
  ) async {
    await tester.pumpWidget(
      wrapApp(
        Row(
          children: [
            FilterChip(
              label: const Text('Friday'),
              selected: true,
              onSelected: (_) {},
            ),
            FilterChip(label: const Text('Sunday'), onSelected: (_) {}),
          ],
        ),
      ),
    );
    Color? ink(String label) =>
        DefaultTextStyle.of(tester.element(find.text(label))).style.color;
    expect(ink('Friday'), KColors.onPrimary);
    expect(ink('Sunday'), KColors.textPrimary);
  });

  testWidgets('news is asked for again only while the app is in front', (
    tester,
  ) async {
    var asked = 0;
    await tester.pumpWidget(
      WhileOpen(onTick: () => asked++, child: const SizedBox()),
    );
    await tester.pump(const Duration(minutes: 2));
    expect(asked, 2);
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.inactive);
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.hidden);
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.paused);
    await tester.pump(const Duration(minutes: 3));
    expect(asked, 2);
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.hidden);
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.inactive);
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
    await tester.pump(const Duration(minutes: 1));
    expect(asked, 3);
    await tester.pumpWidget(const SizedBox());
  });
}
