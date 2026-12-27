import 'package:flutter/foundation.dart';
import 'package:permission_handler/permission_handler.dart';

enum KPermission { camera, location }

enum KPermissionStatus { granted, denied, permanentlyDenied, restricted }

class PermissionGateway {
  const PermissionGateway();

  Future<KPermissionStatus> status(KPermission permission) async =>
      _mapStatus(await _platformPermission(permission).status);

  Future<KPermissionStatus> request(KPermission permission) async {
    // A browser asks by itself when the place or the photo is really taken;
    // the plugin knows no "location when in use" there and only fails.
    if (kIsWeb) return KPermissionStatus.granted;
    return _mapStatus(await _platformPermission(permission).request());
  }

  KPermissionStatus _mapStatus(PermissionStatus status) {
    if (status.isGranted || status.isLimited) return KPermissionStatus.granted;
    if (status.isPermanentlyDenied) {
      return KPermissionStatus.permanentlyDenied;
    }
    if (status.isRestricted) return KPermissionStatus.restricted;
    return KPermissionStatus.denied;
  }

  Future<bool> openSettings() => openAppSettings();

  Permission _platformPermission(KPermission permission) =>
      switch (permission) {
        KPermission.camera => Permission.camera,
        KPermission.location => Permission.locationWhenInUse,
      };
}
