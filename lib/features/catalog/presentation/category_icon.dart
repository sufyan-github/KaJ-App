import 'package:flutter/material.dart';

// The pictures and colours a kind of work can have. The admin console offers
// the same list (admin/lib/category-icons.ts): add to both. The server keeps
// one text: "camera", or "camera:blue" when another colour was chosen.

const _pictures = <String, ({IconData icon, String color})>{
  'home': (icon: Icons.home_repair_service_outlined, color: 'green'),
  'tools': (icon: Icons.handyman_outlined, color: 'orange'),
  'care': (icon: Icons.volunteer_activism_outlined, color: 'pink'),
  'transport': (icon: Icons.local_shipping_outlined, color: 'blue'),
  'education': (icon: Icons.school_outlined, color: 'purple'),
  'computer': (icon: Icons.computer_outlined, color: 'teal'),
  'event': (icon: Icons.celebration_outlined, color: 'brown'),
  'work': (icon: Icons.work_outline, color: 'grey'),
  'web': (icon: Icons.language_outlined, color: 'blue'),
  'code': (icon: Icons.code_outlined, color: 'purple'),
  'app': (icon: Icons.phone_android_outlined, color: 'teal'),
  'chip': (icon: Icons.memory_outlined, color: 'teal'),
  'robot': (icon: Icons.smart_toy_outlined, color: 'purple'),
  'printer': (icon: Icons.print_outlined, color: 'grey'),
  'camera': (icon: Icons.photo_camera_outlined, color: 'pink'),
  'video': (icon: Icons.videocam_outlined, color: 'red'),
  'marketing': (icon: Icons.campaign_outlined, color: 'orange'),
  'design': (icon: Icons.palette_outlined, color: 'pink'),
  'writing': (icon: Icons.edit_note_outlined, color: 'brown'),
  'translate': (icon: Icons.translate_outlined, color: 'blue'),
  'music': (icon: Icons.music_note_outlined, color: 'purple'),
  'electric': (icon: Icons.bolt_outlined, color: 'orange'),
  'plumbing': (icon: Icons.plumbing_outlined, color: 'blue'),
  'paint': (icon: Icons.format_paint_outlined, color: 'orange'),
  'construction': (icon: Icons.construction_outlined, color: 'orange'),
  'cleaning': (icon: Icons.cleaning_services_outlined, color: 'green'),
  'cooking': (icon: Icons.restaurant_outlined, color: 'red'),
  'laundry': (icon: Icons.local_laundry_service_outlined, color: 'blue'),
  'garden': (icon: Icons.yard_outlined, color: 'green'),
  'farm': (icon: Icons.agriculture_outlined, color: 'green'),
  'child': (icon: Icons.child_care_outlined, color: 'pink'),
  'elderly': (icon: Icons.elderly_outlined, color: 'brown'),
  'health': (icon: Icons.medical_services_outlined, color: 'red'),
  'beauty': (icon: Icons.content_cut_outlined, color: 'pink'),
  'delivery': (icon: Icons.delivery_dining_outlined, color: 'red'),
  'driving': (icon: Icons.directions_car_outlined, color: 'blue'),
  'moving': (icon: Icons.inventory_2_outlined, color: 'brown'),
  'shop': (icon: Icons.storefront_outlined, color: 'orange'),
  'office': (icon: Icons.description_outlined, color: 'grey'),
  'sports': (icon: Icons.sports_soccer_outlined, color: 'green'),
  'security': (icon: Icons.shield_outlined, color: 'grey'),
  'pets': (icon: Icons.pets_outlined, color: 'brown'),
  'sewing': (icon: Icons.design_services_outlined, color: 'pink'),
  'clothes': (icon: Icons.checkroom_outlined, color: 'purple'),
  'cake': (icon: Icons.cake_outlined, color: 'brown'),
  'bag': (icon: Icons.shopping_bag_outlined, color: 'teal'),
  'gift': (icon: Icons.card_giftcard_outlined, color: 'blue'),
};

const _colors = <String, Color>{
  'green': Color(0xFF0B7A50),
  'orange': Color(0xFFB4500F),
  'pink': Color(0xFFB92C62),
  'blue': Color(0xFF2461BD),
  'purple': Color(0xFF7047BA),
  'teal': Color(0xFF0C7482),
  'brown': Color(0xFF946010),
  'red': Color(0xFFB3352B),
  'grey': Color(0xFF55665C),
};

const _unknown = 'work';

/// The picture for a category's `icon` text from the server.
IconData categoryIcon(String? value) =>
    (_pictures[value?.split(':').first] ?? _pictures[_unknown]!).icon;

/// Its colour, so a kind of work is recognised before it is read.
Color categoryColor(String? value) {
  final parts = (value ?? '').split(':');
  final chosen = parts.length > 1 ? _colors[parts[1]] : null;
  return chosen ??
      _colors[(_pictures[parts.first] ?? _pictures[_unknown]!).color]!;
}

@visibleForTesting
Iterable<String> get categoryIconKeys => _pictures.keys;
