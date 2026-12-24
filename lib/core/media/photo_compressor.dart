import 'dart:typed_data';

import 'photo_compressor_native.dart'
    if (dart.library.js_interop) 'photo_compressor_web.dart'
    as platform;

/// Shrinks a photo to a JPEG no smaller than [minSide] on its short side
/// (never enlarging it) and drops its metadata, which may hold the place
/// where it was taken.
Future<Uint8List> compressPhoto(
  Uint8List source, {
  required int minSide,
  required int quality,
}) => platform.compressPhoto(source, minSide: minSide, quality: quality);
