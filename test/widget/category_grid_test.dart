import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:kaaj/features/catalog/domain/entities/catalog_category.dart';
import 'package:kaaj/features/catalog/presentation/category_grid.dart';

void main() {
  test('rows come out as even as they can', () {
    expect(evenColumns(11, 8), 6);
    expect(evenColumns(12, 8), 6);
    expect(evenColumns(8, 8), 8);
    expect(evenColumns(17, 8), 6);
    expect(evenColumns(11, 4), 4);
    expect(evenColumns(9, 4), 3);
    expect(evenColumns(3, 4), 4);
  });

  testWidgets('eleven services on a wide page stand six over a centred five', (
    tester,
  ) async {
    await tester.binding.setSurfaceSize(const Size(608, 600));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: CategoryGrid(
            categories: [
              for (var i = 0; i < 11; i++)
                CatalogCategory(
                  id: '$i',
                  slug: 's$i',
                  nameEn: 'S$i',
                  nameBn: 'S$i',
                  sortOrder: i,
                  icon: 'home',
                ),
            ],
            onTap: (_) {},
          ),
        ),
      ),
    );
    Offset at(int i) => tester.getCenter(find.byKey(ValueKey('category-$i')));
    expect(at(5).dy, at(0).dy);
    expect(at(6).dy, greaterThan(at(0).dy));
    expect(at(10).dy, at(6).dy);
    // The same space is left on both sides of the last row.
    expect(at(6).dx - 0, closeTo(608 - at(10).dx, 1));
  });
}
