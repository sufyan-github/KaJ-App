import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../core/theme/app_theme.dart';
import '../../../../core/widgets/k_localized_text.dart';
import '../../../onboarding/domain/onboarding_state.dart';
import '../../../profile/presentation/controllers/me_provider.dart';
import '../../../settings/presentation/settings_screens.dart'
    show settingsMessage;

/// "I give work" or "I do work", one tap away on top of home.
class HomeModeSwitch extends ConsumerStatefulWidget {
  const HomeModeSwitch({required this.role, super.key});

  final KaajRole role;

  @override
  ConsumerState<HomeModeSwitch> createState() => _HomeModeSwitchState();
}

class _HomeModeSwitchState extends ConsumerState<HomeModeSwitch> {
  /// The side being switched to, until home shows it.
  KaajRole? _pending;

  Future<void> _switch(KaajRole role) async {
    if (_pending != null || role == widget.role) return;
    setState(() => _pending = role);
    try {
      await ref.read(activeRoleSwitcherProvider).switchTo(role);
    } on Object catch (error) {
      if (!mounted) return;
      setState(() => _pending = null);
      ScaffoldMessenger.of(context)
        ..hideCurrentSnackBar()
        ..showSnackBar(
          SnackBar(content: KLocalizedText(settingsMessage(error))),
        );
    }
  }

  @override
  void didUpdateWidget(HomeModeSwitch oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.role == _pending) _pending = null;
  }

  @override
  Widget build(BuildContext context) {
    final shown = _pending ?? widget.role;
    return Container(
      padding: const EdgeInsets.all(4),
      decoration: BoxDecoration(
        color: KColors.surfaceAlt,
        borderRadius: BorderRadius.circular(14),
      ),
      child: Row(
        children: [
          for (final (role, label) in const [
            (KaajRole.customer, 'কাজ দেব'),
            (KaajRole.worker, 'কাজ করব'),
          ])
            Expanded(
              child: Semantics(
                button: true,
                inMutuallyExclusiveGroup: true,
                selected: role == shown,
                child: Material(
                  color: role == shown ? KColors.primary : Colors.transparent,
                  borderRadius: BorderRadius.circular(11),
                  child: InkWell(
                    key: ValueKey('home-mode-${role.name}'),
                    borderRadius: BorderRadius.circular(11),
                    onTap: () => _switch(role),
                    child: Padding(
                      padding: const EdgeInsets.symmetric(vertical: 11),
                      child: KLocalizedText(
                        label,
                        textAlign: TextAlign.center,
                        style: Theme.of(context).textTheme.labelLarge?.copyWith(
                          color: role == shown
                              ? KColors.onPrimary
                              : KColors.textSecondary,
                        ),
                      ),
                    ),
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }
}
