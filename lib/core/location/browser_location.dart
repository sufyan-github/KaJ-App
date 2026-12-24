import 'location_gateway.dart';

/// Phones read their position through the native channel instead.
Future<KLocation> browserLocation() =>
    throw UnsupportedError('Only available in a browser.');
