import 'package:flutter/material.dart';

/// The picture for a category's `icon` key from the server.
IconData categoryIcon(String? key) => switch (key) {
  'home' => Icons.home_repair_service_outlined,
  'tools' => Icons.handyman_outlined,
  'care' => Icons.volunteer_activism_outlined,
  'transport' => Icons.local_shipping_outlined,
  'education' => Icons.school_outlined,
  'computer' => Icons.computer_outlined,
  'event' => Icons.celebration_outlined,
  _ => Icons.work_outline,
};
