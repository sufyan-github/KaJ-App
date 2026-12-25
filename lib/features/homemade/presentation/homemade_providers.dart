import 'dart:typed_data';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:image_picker/image_picker.dart';

import '../../../core/network/paged_list.dart';
import '../../../core/session/user_session.dart';
import '../../auth/presentation/controllers/auth_providers.dart';
import '../../trust_safety/presentation/trust_safety_providers.dart';
import '../data/homemade_repository.dart';
import '../domain/homemade_models.dart';

final homemadeRepositoryProvider = Provider<HomemadeRepository>(
  (ref) => HomemadeRepository(ref.watch(dioProvider)),
);

/// Empty while an administrator has the part switched off.
final homemadeKindsProvider = FutureProvider<List<HomemadeKind>>(
  (ref) => ref.watch(homemadeRepositoryProvider).kinds(),
);

typedef HomemadeFilter = ({bool isGuest, String? kindId, String search});

final homemadeProductsProvider = FutureProvider.autoDispose
    .family<PagedList<HomemadeProduct>, HomemadeFilter>(
      (ref, filter) => ref
          .watch(homemadeRepositoryProvider)
          .products(
            isGuest: filter.isGuest,
            kindId: filter.kindId,
            search: filter.search.isEmpty ? null : filter.search,
          ),
    );

final homemadeNearbyProvider = FutureProvider<List<HomemadeProduct>>((ref) {
  ref.watch(sessionEpochProvider);
  return ref.watch(homemadeRepositoryProvider).nearby();
});

final homemadeProductProvider = FutureProvider.autoDispose
    .family<HomemadeProduct, ({String id, bool isGuest})>(
      (ref, key) => ref
          .watch(homemadeRepositoryProvider)
          .product(key.id, isGuest: key.isGuest),
    );

final homemadeShopProvider = FutureProvider<HomemadeShop>((ref) {
  ref.watch(sessionEpochProvider);
  return ref.watch(homemadeRepositoryProvider).shop();
});

final homemadeOrdersProvider = FutureProvider.autoDispose
    .family<PagedList<HomemadeOrder>, bool>(
      (ref, selling) =>
          ref.watch(homemadeRepositoryProvider).orders(selling: selling),
    );

final homemadeOrderProvider = FutureProvider.autoDispose
    .family<HomemadeOrder, String>(
      (ref, id) => ref.watch(homemadeRepositoryProvider).orderById(id),
    );

/// Lets the person pick up to [most] photos.
final homemadePhotoPickerProvider =
    Provider<Future<List<Uint8List>> Function(int most)>(
      (ref) => (most) async {
        final picker = ImagePicker();
        final images = most == 1
            ? [?await picker.pickImage(source: ImageSource.gallery)]
            : await picker.pickMultiImage(limit: most);
        return Future.wait(
          images.take(most).map((image) => image.readAsBytes()),
        );
      },
    );

/// Uploads one photo and returns its document id.
final homemadePhotoUploaderProvider =
    Provider<Future<String> Function(Uint8List bytes)>((ref) {
      final repository = ref.watch(trustSafetyRepositoryProvider);
      return (bytes) => repository.uploadImage('HOMEMADE_PHOTO', bytes);
    });
