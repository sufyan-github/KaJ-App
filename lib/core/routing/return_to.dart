import 'package:flutter_riverpod/flutter_riverpod.dart';

/// Where someone was heading before they had to sign in: the job a guest
/// tapped, or the page a link or a browser refresh asked for. Kept in memory
/// only, and used once.
class ReturnTo {
  String? _location;

  void remember(String location) => _location = location;

  String? take() {
    final location = _location;
    _location = null;
    return location;
  }

  String? peek() => _location;

  void forget() => _location = null;
}

final returnToProvider = Provider<ReturnTo>((ref) => ReturnTo());
