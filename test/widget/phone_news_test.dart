import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:kaaj/core/push/phone_news.dart';
import 'package:kaaj/features/notifications/presentation/phone_news_host.dart';

import '../support/fake_api.dart';
import '../support/pump_app.dart';

class _Phone extends PhoneNews {
  _Phone({this.allowed = true});

  bool allowed;
  int asked = 0;
  final address = StreamController<String>();
  final news = StreamController<void>();
  final tapped = StreamController<Map<String, dynamic>>();

  @override
  bool get isAvailable => true;
  @override
  Future<void> start() async {}
  @override
  Future<bool> isAllowed() async => allowed;
  @override
  Future<bool> ask() async {
    asked++;
    return allowed = true;
  }

  @override
  Stream<String> addresses() => address.stream;
  @override
  Stream<void> arrived() => news.stream;
  @override
  Stream<Map<String, dynamic>> opened() => tapped.stream;
}

void main() {
  const asked = {
    'state': 'ASKED',
    'needsYou': true,
    'jobId': 'job-1',
    'jobTitle': 'Shop lights',
    'pricePoisha': '150000',
    'startsAt': '2030-01-04T12:00:00Z',
    'assignmentId': 'asg-1',
    'other': {
      'userId': 'u-2',
      'callName': 'Rahima',
      'displayName': 'Rahima K.',
    },
  };

  FakeApi api() => FakeApi()
    ..on('POST /auth/devices', FakeResponse.data({'id': 'device-1'}))
    ..on('POST /notifications/n-1/read', FakeResponse.data({}))
    ..on(
      'GET /me/work',
      FakeResponse.data({
        'items': [asked],
      }),
    );

  testWidgets('tells the server where this phone is, and again on change', (
    tester,
  ) async {
    final phone = _Phone();
    final server = api();
    await pumpRouted(
      tester,
      api: server,
      home: const Scaffold(body: PhoneNewsHost()),
      overrides: [phoneNewsProvider.overrideWithValue(phone)],
    );
    phone.address.add('first');
    await tester.pumpAndSettle();
    phone.address.add('second');
    await tester.pumpAndSettle();
    expect(
      server
          .called('POST /auth/devices')
          .map((call) => (call.data! as Map)['fcmToken']),
      ['first', 'second'],
    );
  });

  testWidgets('news that were tapped open the page of that work', (
    tester,
  ) async {
    final phone = _Phone();
    await pumpRouted(
      tester,
      api: api(),
      home: const Scaffold(body: PhoneNewsHost()),
      overrides: [phoneNewsProvider.overrideWithValue(phone)],
    );
    phone.tapped.add({
      'notificationId': 'n-1',
      'type': 'BOOKING_REQUESTED',
      'jobId': 'job-1',
      'deepLink': '/assignments/asg-1',
    });
    await tester.pumpAndSettle();
    expect(find.text('Rahima is asking you to do a job'), findsOneWidget);
  });

  testWidgets('asks for the permission only while it is missing', (
    tester,
  ) async {
    final phone = _Phone(allowed: false);
    await pumpRouted(
      tester,
      api: api(),
      initial: '/work/worker/job-1',
      size: const Size(400, 1400),
      overrides: [phoneNewsProvider.overrideWithValue(phone)],
    );
    await tester.tap(find.text('Send me news'));
    await tester.pumpAndSettle();
    expect(phone.asked, 1);
    expect(find.byKey(const ValueKey('allow-phone-news')), findsNothing);
  });

  test('is off in a build without its values', () {
    expect(const PhoneNews().isAvailable, isFalse);
  });
}
