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

/// Its colour, so a kind of work is recognised before it is read.
Color categoryColor(String? key) => switch (key) {
  'home' => const Color(0xFF0B7A50),
  'tools' => const Color(0xFFB4500F),
  'care' => const Color(0xFFB92C62),
  'transport' => const Color(0xFF2461BD),
  'education' => const Color(0xFF7047BA),
  'computer' => const Color(0xFF0C7482),
  'event' => const Color(0xFF946010),
  _ => const Color(0xFF55665C),
};
