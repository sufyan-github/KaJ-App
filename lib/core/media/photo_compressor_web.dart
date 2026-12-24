import 'dart:js_interop';
import 'dart:math';
import 'dart:typed_data';

import 'package:web/web.dart' as web;

/// Redraws the photo on a canvas: that both shrinks it and leaves every bit of
/// metadata behind. The browser turns it upright first.
Future<Uint8List> compressPhoto(
  Uint8List source, {
  required int minSide,
  required int quality,
}) async {
  final blob = web.Blob([source.toJS].toJS);
  final bitmap = await web.window.createImageBitmap(blob).toDart;
  try {
    final scale = min(1, minSide / min(bitmap.width, bitmap.height));
    final width = max(1, (bitmap.width * scale).round());
    final height = max(1, (bitmap.height * scale).round());
    final canvas = web.OffscreenCanvas(width, height);
    final context =
        canvas.getContext('2d')! as web.OffscreenCanvasRenderingContext2D
          // JPEG has no transparency; without this it would turn black.
          ..fillStyle = '#ffffff'.toJS
          ..fillRect(0, 0, width, height);
    context.drawImage(bitmap, 0, 0, width, height);
    final output = await canvas
        .convertToBlob(
          web.ImageEncodeOptions(type: 'image/jpeg', quality: quality / 100),
        )
        .toDart;
    final buffer = await output.arrayBuffer().toDart;
    return buffer.toDart.asUint8List();
  } finally {
    bitmap.close();
  }
}
