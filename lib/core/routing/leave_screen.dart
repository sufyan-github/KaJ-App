import 'package:flutter/widgets.dart';
import 'package:go_router/go_router.dart';

extension LeaveScreen on BuildContext {
  /// Goes back once a screen has done its work, or to [fallback] when nothing
  /// is behind it: opened from a link, or refreshed in the browser. A bare
  /// `pop()` throws there, and the saved work then reads as a failure.
  void leaveScreen(String fallback, [Object? result]) =>
      canPop() ? pop(result) : go(fallback);
}
