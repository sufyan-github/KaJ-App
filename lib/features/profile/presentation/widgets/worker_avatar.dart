import 'package:flutter/material.dart';

import '../../../../core/theme/app_theme.dart';
import '../../domain/public_worker_profile.dart';

/// The worker's photo, or the first letter of the name.
class WorkerAvatar extends StatelessWidget {
  const WorkerAvatar({required this.worker, this.radius = 22, super.key});

  final double radius;
  final PublicWorkerProfile worker;

  @override
  Widget build(BuildContext context) {
    final name = worker.displayName.trim();
    return ExcludeSemantics(
      child: CircleAvatar(
        radius: radius,
        backgroundColor: KColors.surfaceAlt,
        foregroundColor: KColors.primary,
        foregroundImage: worker.photoUrl == null
            ? null
            : NetworkImage(worker.photoUrl!),
        child: name.isEmpty
            ? const Icon(Icons.person)
            : Text(
                name.characters.first,
                textScaler: TextScaler.noScaling,
                style: TextStyle(
                  fontSize: radius * .85,
                  fontWeight: FontWeight.w600,
                ),
              ),
      ),
    );
  }
}
