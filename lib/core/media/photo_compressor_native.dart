import 'dart:typed_data';

import 'package:flutter_image_compress/flutter_image_compress.dart';

Future<Uint8List> compressPhoto(
  Uint8List source, {
  required int minSide,
  required int quality,
}) => FlutterImageCompress.compressWithList(
  source,
  minWidth: minSide,
  minHeight: minSide,
  quality: quality,
  format: CompressFormat.jpeg,
);
