import 'package:flutter/material.dart';

import '../../../core/theme/app_theme.dart';
import '../../../core/widgets/k_localized_text.dart';

/// The words the server knows, with what the person taps.
const stopReasons = <({String code, String label})>[
  (code: 'NO_SUITABLE_WORK', label: 'পছন্দের কাজ পাইনি'),
  (code: 'TOO_COSTLY', label: 'খরচ বেশি লাগে'),
  (code: 'NO_LONGER_NEEDED', label: 'কাজ হয়ে গেছে, এখন লাগবে না'),
  (code: 'HARD_TO_USE', label: 'অ্যাপ বুঝতে সমস্যা'),
  (code: 'OTHER', label: 'অন্য কারণ'),
];

/// Asked only once the charge has stopped, so it is never in the way of
/// leaving. One tap answers; no answer is fine too, and a failure to send it
/// is nobody's problem.
class StopReasonQuestion extends StatefulWidget {
  const StopReasonQuestion({required this.onAnswer, super.key});

  final Future<void> Function(String code) onAnswer;

  @override
  State<StopReasonQuestion> createState() => _StopReasonQuestionState();
}

class _StopReasonQuestionState extends State<StopReasonQuestion> {
  String? _chosen;

  void _choose(String code) {
    if (_chosen == code) return;
    setState(() => _chosen = code);
    widget.onAnswer(code).ignore();
  }

  @override
  Widget build(BuildContext context) {
    final textTheme = Theme.of(context).textTheme;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        KLocalizedText('কেন বন্ধ করলেন?', style: textTheme.titleMedium),
        Semantics(
          liveRegion: true,
          child: KLocalizedText(
            _chosen == null ? 'না বললেও চলবে' : 'জানানোর জন্য ধন্যবাদ',
            style: textTheme.bodyMedium?.copyWith(color: KColors.textSecondary),
          ),
        ),
        const SizedBox(height: KSpacing.sm),
        for (final reason in stopReasons)
          Padding(
            padding: const EdgeInsets.only(bottom: KSpacing.sm),
            child: _Reason(
              label: reason.label,
              selected: reason.code == _chosen,
              onTap: () => _choose(reason.code),
            ),
          ),
      ],
    );
  }
}

class _Reason extends StatelessWidget {
  const _Reason({
    required this.label,
    required this.selected,
    required this.onTap,
  });

  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => Semantics(
    button: true,
    inMutuallyExclusiveGroup: true,
    selected: selected,
    child: Material(
      color: selected ? KColors.surfaceAlt : KColors.surface,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(13),
        side: BorderSide(
          color: selected ? KColors.primary : KColors.border,
          width: selected ? 2 : 1,
        ),
      ),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: ConstrainedBox(
          constraints: const BoxConstraints(minHeight: 48),
          child: Padding(
            padding: const EdgeInsets.symmetric(
              horizontal: KSpacing.md,
              vertical: KSpacing.sm,
            ),
            child: Row(
              children: [
                Expanded(child: KLocalizedText(label)),
                if (selected)
                  const Icon(Icons.check_rounded, color: KColors.primary),
              ],
            ),
          ),
        ),
      ),
    ),
  );
}
