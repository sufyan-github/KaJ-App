import 'dart:math' as math;

enum ServiceLocationType { city, thana, area }

class ServiceLocation {
  const ServiceLocation({
    required this.id,
    required this.type,
    required this.nameEn,
    required this.nameBn,
    this.parentId,
    this.latitude,
    this.longitude,
    this.radiusKm,
  });

  final String id;
  final double? latitude;
  final double? longitude;
  final String nameBn;
  final String nameEn;
  final String? parentId;
  final double? radiusKm;
  final ServiceLocationType type;

  String nameFor(String languageCode) => languageCode == 'en' ? nameEn : nameBn;
}

/// Farther than this is another town: better to ask than to guess.
const _farthestAreaKm = 15.0;

/// The area whose centre is nearest, or null when none is near.
ServiceLocation? nearestArea(
  Iterable<ServiceLocation> areas,
  double latitude,
  double longitude,
) {
  ServiceLocation? nearest;
  var least = _farthestAreaKm;
  for (final area in areas) {
    final lat = area.latitude;
    final lng = area.longitude;
    if (lat == null || lng == null) continue;
    final km = _distanceKm(latitude, longitude, lat, lng);
    if (km <= least) {
      least = km;
      nearest = area;
    }
  }
  return nearest;
}

double _distanceKm(double aLat, double aLng, double bLat, double bLng) {
  const kmPerDegree = 111.32;
  final north = (bLat - aLat) * kmPerDegree;
  final east =
      (bLng - aLng) * kmPerDegree * math.cos((aLat + bLat) / 2 * math.pi / 180);
  return math.sqrt(north * north + east * east);
}
