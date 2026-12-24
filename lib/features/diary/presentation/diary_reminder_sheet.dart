import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/formatting/kaaj_format.dart';
import '../../../core/localization/kaaj_localizations.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/widgets/k_localized_text.dart';
import '../../../core/widgets/k_primary_button.dart';
import '../../billing/presentation/billing_providers.dart';
import '../domain/diary_models.dart';

/// A polite message about money owed. KAAJ sends nothing by itself: the
/// person reads it, changes it and picks who gets it in WhatsApp.
Future<void> showDiaryReminder(
  BuildContext context,
  WidgetRef ref,
  DiaryEntry entry,
) => showModalBottomSheet<void>(
  context: context,
  showDragHandle: true,
  isScrollControlled: true,
  builder: (_) => _ReminderSheet(
    entry: entry,
    launcher: ref.read(externalUriLauncherProvider),
  ),
);

class _ReminderSheet extends StatefulWidget {
  const _ReminderSheet({required this.entry, required this.launcher});

  final DiaryEntry entry;
  final ExternalUriLauncher launcher;

  @override
  State<_ReminderSheet> createState() => _ReminderSheetState();
}

class _ReminderSheetState extends State<_ReminderSheet> {
  final _controller = TextEditingController();
  String? _notice;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_controller.text.isNotEmpty) return;
    final due = KFormat.money(context, widget.entry.due);
    final title = widget.entry.title;
    _controller.text = KaajLocalizations.isEnglish(context)
        ? 'Hello. $due is still due for "$title". Please send it when convenient. Thank you.'
        : 'আসসালামু আলাইকুম। “$title” কাজের $due বাকি আছে। সুবিধামতো দিলে ভালো হয়। ধন্যবাদ।';
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  Future<void> _send() async {
    final opened = await widget.launcher(
      Uri.https('wa.me', '/', {'text': _controller.text}),
    );
    if (!mounted) return;
    if (opened) {
      Navigator.pop(context);
    } else {
      setState(() => _notice = 'WhatsApp খোলা যায়নি। মেসেজটি কপি করে পাঠান।');
    }
  }

  Future<void> _copy() async {
    await Clipboard.setData(ClipboardData(text: _controller.text));
    if (mounted) setState(() => _notice = 'মেসেজ কপি হয়েছে');
  }

  @override
  Widget build(BuildContext context) => SafeArea(
    child: SingleChildScrollView(
      padding: EdgeInsets.fromLTRB(
        KSpacing.lg,
        0,
        KSpacing.lg,
        KSpacing.lg + MediaQuery.viewInsetsOf(context).bottom,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        mainAxisSize: MainAxisSize.min,
        children: [
          TextField(
            controller: _controller,
            minLines: 3,
            maxLines: 6,
            decoration: InputDecoration(
              labelText: KaajLocalizations.text(context, 'তাগাদার মেসেজ'),
            ),
          ),
          if (_notice case final notice?) ...[
            const SizedBox(height: KSpacing.sm),
            Semantics(liveRegion: true, child: KLocalizedText(notice)),
          ],
          const SizedBox(height: KSpacing.md),
          KPrimaryButton(
            icon: Icons.chat_outlined,
            label: 'WhatsApp-এ পাঠান',
            onPressed: _send,
          ),
          const SizedBox(height: KSpacing.sm),
          OutlinedButton.icon(
            onPressed: _copy,
            icon: const Icon(Icons.copy_outlined),
            label: const KLocalizedText('মেসেজ কপি করুন'),
          ),
        ],
      ),
    ),
  );
}
