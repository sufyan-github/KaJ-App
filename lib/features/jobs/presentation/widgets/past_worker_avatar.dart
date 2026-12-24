import 'package:flutter/material.dart';

import '../../../../core/theme/app_theme.dart';
import '../../../../core/widgets/k_network_image.dart';
import '../../domain/past_worker.dart';

class PastWorkerAvatar extends StatelessWidget {
  const PastWorkerAvatar({required this.worker, super.key});

  final PastWorker worker;

  static const _size = 44.0;

  @override
  Widget build(BuildContext context) => switch (worker.photoUrl) {
    final url? => KNetworkImage(
      url: url,
      width: _size,
      height: _size,
      borderRadius: BorderRadius.circular(_size / 2),
    ),
    null => const CircleAvatar(
      radius: _size / 2,
      backgroundColor: KColors.surfaceAlt,
      foregroundColor: KColors.primary,
      child: Icon(Icons.person_rounded),
    ),
  };
}
