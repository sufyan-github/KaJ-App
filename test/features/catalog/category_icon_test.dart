import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:kaaj/features/catalog/presentation/category_icon.dart';

void main() {
  test('a stored picture may carry its own colour', () {
    expect(categoryIcon('camera'), Icons.photo_camera_outlined);
    expect(categoryIcon('camera:blue'), Icons.photo_camera_outlined);
    expect(categoryColor('camera:blue'), categoryColor('transport'));
    expect(categoryColor('camera:nothing'), categoryColor('camera'));
  });

  test('an unknown or missing picture is a briefcase', () {
    for (final value in [null, '', 'nothing', 'nothing:blue']) {
      expect(categoryIcon(value), Icons.work_outline);
    }
  });

  test('every picture is different', () {
    final icons = categoryIconKeys.map(categoryIcon).toSet();
    expect(icons, hasLength(categoryIconKeys.length));
    expect(categoryIconKeys.length, greaterThan(40));
  });
}
