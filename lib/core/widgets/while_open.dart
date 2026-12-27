import 'dart:async';

import 'package:flutter/widgets.dart';

/// Runs [onTick] again and again while its place in the tree lives and the
/// app is in front; in the background it stays quiet. For news somebody else
/// makes (an application, a message) that would otherwise wait for a restart.
class WhileOpen extends StatefulWidget {
  const WhileOpen({
    required this.onTick,
    required this.child,
    this.every = const Duration(minutes: 1),
    super.key,
  });

  final Widget child;
  final Duration every;
  final VoidCallback onTick;

  @override
  State<WhileOpen> createState() => _WhileOpenState();
}

class _WhileOpenState extends State<WhileOpen> {
  late final Timer _timer = Timer.periodic(widget.every, (_) {
    final state = WidgetsBinding.instance.lifecycleState;
    if (state == null || state == AppLifecycleState.resumed) widget.onTick();
  });

  @override
  void initState() {
    super.initState();
    _timer;
  }

  @override
  void dispose() {
    _timer.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => widget.child;
}
