import 'dart:async';
import 'dart:ui' as ui;

import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/painting.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/errors/error_mapper.dart';
import '../../../core/session/user_session.dart';
import '../../auth/presentation/controllers/auth_providers.dart';
import '../domain/work_card.dart';

final workCardProvider =
    AsyncNotifierProvider.autoDispose<WorkCardController, WorkCard>(
      WorkCardController.new,
    );

class WorkCardController extends AutoDisposeAsyncNotifier<WorkCard> {
  static const _path = '/me/work-card';

  @override
  Future<WorkCard> build() async {
    ref.watch(sessionEpochProvider);
    try {
      final response = await ref
          .watch(dioProvider)
          .get<Map<String, dynamic>>(_path);
      return _read(response.data);
    } on Object catch (error) {
      throw ErrorMapper.from(error);
    }
  }

  /// Keeps the card on screen when it fails; the caller shows why.
  Future<void> change({bool? active, bool? showPhoto}) async {
    try {
      final response = await ref
          .read(dioProvider)
          .patch<Map<String, dynamic>>(
            _path,
            data: {'active': ?active, 'showPhoto': ?showPhoto},
          );
      state = AsyncData(_read(response.data));
    } on Object catch (error) {
      throw ErrorMapper.from(error);
    }
  }

  static WorkCard _read(Map<String, dynamic>? body) =>
      WorkCard.fromJson(Map<String, dynamic>.from(body!['data'] as Map));
}

/// The photo as a decoded picture: a shared image is drawn in one go and
/// cannot wait for a download. Null when it does not load.
final cardPhotoProvider = FutureProvider.autoDispose.family<ui.Image?, String>((
  ref,
  url,
) {
  final done = Completer<ui.Image?>();
  final stream = CachedNetworkImageProvider(
    url,
    maxWidth: 900,
  ).resolve(ImageConfiguration.empty);
  late final ImageStreamListener listener;
  listener = ImageStreamListener(
    (info, _) {
      if (!done.isCompleted) done.complete(info.image);
    },
    onError: (_, _) {
      if (!done.isCompleted) done.complete(null);
    },
  );
  stream.addListener(listener);
  ref.onDispose(() => stream.removeListener(listener));
  return done.future;
});
