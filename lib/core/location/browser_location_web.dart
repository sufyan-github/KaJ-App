import 'dart:async';
import 'dart:js_interop';

import 'package:flutter/services.dart';
import 'package:web/web.dart' as web;

import 'location_gateway.dart';

/// Asks the browser for a fresh position. Fails with the same codes as the
/// native channel, so screens explain both the same way.
Future<KLocation> browserLocation() {
  final result = Completer<KLocation>();
  web.window.navigator.geolocation.getCurrentPosition(
    ((web.GeolocationPosition position) {
      final capturedAt = DateTime.fromMillisecondsSinceEpoch(
        position.timestamp,
      );
      final age = DateTime.now().difference(capturedAt);
      result.complete(
        KLocation(
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracyM: position.coords.accuracy,
          capturedAt: capturedAt,
          // A browser cannot tell a faked position from a real one.
          mockLocation: false,
          age: age.isNegative ? Duration.zero : age,
        ),
      );
    }).toJS,
    ((web.GeolocationPositionError error) {
      result.completeError(
        PlatformException(
          code: error.code == web.GeolocationPositionError.PERMISSION_DENIED
              ? 'PERMISSION_DENIED'
              : 'LOCATION_UNAVAILABLE',
          message: error.message,
        ),
      );
    }).toJS,
    web.PositionOptions(
      enableHighAccuracy: true,
      maximumAge: 0,
      timeout: 20000,
    ),
  );
  return result.future;
}
