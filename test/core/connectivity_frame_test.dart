import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:kaaj/core/connectivity/app_connectivity_frame.dart';
import 'package:kaaj/core/connectivity/connectivity_service.dart';
import 'package:kaaj/core/widgets/k_offline_banner.dart';
import 'package:kaaj/l10n/generated/app_localizations.dart';

void main() {
  testWidgets('offline connectivity state renders the persistent banner', (
    tester,
  ) async {
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          isOnlineProvider.overrideWith((ref) => Stream.value(false)),
        ],
        child: const MaterialApp(
          locale: Locale('en'),
          supportedLocales: AppLocalizations.supportedLocales,
          localizationsDelegates: [
            AppLocalizations.delegate,
            GlobalMaterialLocalizations.delegate,
            GlobalCupertinoLocalizations.delegate,
            GlobalWidgetsLocalizations.delegate,
          ],
          home: Scaffold(
            body: AppConnectivityFrame(child: Text('Cached content')),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(
      find.text('You are offline. Some information may be out of date.'),
      findsOneWidget,
    );
    expect(find.text('Cached content'), findsOneWidget);
  });

  testWidgets('the banner never covers the top of a page', (tester) async {
    final online = StreamController<bool>();
    addTearDown(online.close);
    var taps = 0;
    await tester.pumpWidget(
      ProviderScope(
        overrides: [isOnlineProvider.overrideWith((ref) => online.stream)],
        child: MaterialApp(
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          builder: (_, child) => AppConnectivityFrame(child: child!),
          home: Scaffold(
            appBar: AppBar(
              actions: [
                TextButton(
                  onPressed: () => taps++,
                  child: const Text('Log in'),
                ),
              ],
            ),
            body: const TextField(),
          ),
        ),
      ),
    );
    await tester.enterText(find.byType(TextField), 'half a sentence');
    online.add(false);
    await tester.pumpAndSettle();
    await tester.tap(find.text('Log in'));
    expect(taps, 1);
    expect(
      tester.getTopLeft(find.byType(AppBar)).dy,
      tester.getBottomLeft(find.byType(KOfflineBanner)).dy,
    );
    // What was typed is still there, also when the connection is back.
    online.add(true);
    await tester.pumpAndSettle();
    expect(find.byType(KOfflineBanner), findsNothing);
    expect(tester.getTopLeft(find.byType(AppBar)).dy, 0);
    expect(find.text('half a sentence'), findsOneWidget);
  });
}
