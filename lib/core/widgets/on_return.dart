import 'package:flutter/widgets.dart';

/// Calls [onReturn] when someone comes back to the app, at most once in
/// [every]: what an administrator changed meanwhile then shows without a
/// restart.
class OnReturn extends StatefulWidget {
  const OnReturn({
    required this.onReturn,
    required this.child,
    this.every = const Duration(minutes: 1),
    super.key,
  });

  final Widget child;
  final Duration every;
  final VoidCallback onReturn;

  @override
  State<OnReturn> createState() => _OnReturnState();
}

class _OnReturnState extends State<OnReturn> {
  late final AppLifecycleListener _listener;
  final _sinceLast = Stopwatch()..start();
  bool _first = true;

  @override
  void initState() {
    super.initState();
    _listener = AppLifecycleListener(onResume: _returned);
  }

  void _returned() {
    if (!_first && _sinceLast.elapsed < widget.every) return;
    _first = false;
    _sinceLast.reset();
    widget.onReturn();
  }

  @override
  void dispose() {
    _listener.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => widget.child;
}
