import 'dart:typed_data';
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';

/// Draws [child] at [size] without showing it, and returns it as a PNG.
///
/// Used where text must leave the app looking right: PDF writers do not join
/// Bangla letters, Flutter's own text engine does. [child] gets no inherited
/// widgets from the app, so it has to carry its texts and colours itself.
Future<Uint8List> widgetToPng(
  ui.FlutterView view,
  Widget child, {
  required Size size,
  double pixelRatio = 3,
}) async {
  final boundary = RenderRepaintBoundary();
  final renderView = RenderView(
    view: view,
    configuration: ViewConfiguration(
      logicalConstraints: BoxConstraints.tight(size),
      physicalConstraints: BoxConstraints.tight(size * pixelRatio),
      devicePixelRatio: pixelRatio,
    ),
    child: boundary,
  );
  final pipeline = PipelineOwner()..rootNode = renderView;
  renderView.prepareInitialFrame();
  final focus = FocusManager();
  final owner = BuildOwner(focusManager: focus);
  RenderObjectToWidgetElement<RenderBox> attach(
    Widget? widget, [
    RenderObjectToWidgetElement<RenderBox>? element,
  ]) => RenderObjectToWidgetAdapter<RenderBox>(
    container: boundary,
    child: widget,
  ).attachToRenderTree(owner, element);

  final root = attach(
    MediaQuery(
      data: MediaQueryData(size: size, devicePixelRatio: pixelRatio),
      child: Directionality(textDirection: TextDirection.ltr, child: child),
    ),
  );
  try {
    owner
      ..buildScope(root)
      ..finalizeTree();
    pipeline
      ..flushLayout()
      ..flushCompositingBits()
      ..flushPaint();
    final image = await boundary.toImage(pixelRatio: pixelRatio);
    final data = await image.toByteData(format: ui.ImageByteFormat.png);
    image.dispose();
    return data!.buffer.asUint8List();
  } finally {
    // Takes the widgets down again, so their state objects are disposed.
    attach(null, root);
    owner
      ..buildScope(root)
      ..finalizeTree();
    pipeline.rootNode = null;
    renderView.dispose();
    focus.dispose();
  }
}
