import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../../core/errors/failure_copy.dart';
import '../../../core/formatting/kaaj_format.dart';
import '../../../core/formatting/widget_png.dart';
import '../../../core/localization/kaaj_localizations.dart';
import '../../../core/routing/app_router.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/widgets/k_icon_facts.dart';
import '../../../core/widgets/k_localized_text.dart';
import '../../../core/widgets/k_primary_button.dart';
import '../../diary/presentation/diary_share_sheet.dart';
import '../../jobs/presentation/widgets/opportunity_listing.dart';
import '../domain/work_card.dart';
import 'work_card_pictures.dart';
import 'work_card_providers.dart';

/// The worker's ID card. Nobody else can open it until the worker turns it
/// on here, and they can close it again at any time.
class WorkCardScreen extends ConsumerStatefulWidget {
  const WorkCardScreen({super.key});

  @override
  ConsumerState<WorkCardScreen> createState() => _WorkCardScreenState();
}

class _WorkCardScreenState extends ConsumerState<WorkCardScreen> {
  bool _busy = false;

  @override
  Widget build(BuildContext context) {
    final card = ref.watch(workCardProvider);
    return Scaffold(
      appBar: AppBar(title: const KLocalizedText('আমার কাজের কার্ড')),
      body: card.when(
        skipLoadingOnRefresh: true,
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (error, _) => RetryPanel(
          error: error,
          label: 'কার্ড আনা যায়নি।',
          onRetry: () => ref.invalidate(workCardProvider),
        ),
        data: (card) => RefreshIndicator(
          onRefresh: () => ref.refresh(workCardProvider.future),
          child: ListView(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: const EdgeInsets.all(KSpacing.md),
            children: _content(context, card),
          ),
        ),
      ),
    );
  }

  List<Widget> _content(BuildContext context, WorkCard card) {
    final texts = WorkCardTexts(context, card);
    final photo = card.photoUrl == null
        ? null
        : ref.watch(cardPhotoProvider(card.photoUrl!));
    // A picture shared before the photo arrives would go out without it.
    final photoLoading = photo?.isLoading ?? false;
    final image = photo?.valueOrNull;
    return [
      Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 520),
          child: ClipRRect(
            borderRadius: BorderRadius.circular(KRadius.lg),
            child: MediaQuery.withNoTextScaling(
              child: FittedBox(
                child: WorkCardFace(texts: texts, photo: image),
              ),
            ),
          ),
        ),
      ),
      const SizedBox(height: KSpacing.lg),
      if (!card.isVerified) ...[
        const KLocalizedText(
          'NID আর সেলফি যাচাই হলে কার্ড চালু করতে পারবেন।',
          textAlign: TextAlign.center,
        ),
        const SizedBox(height: KSpacing.md),
        KPrimaryButton(
          icon: Icons.verified_user_outlined,
          label: 'পরিচয় যাচাই করুন',
          onPressed: () => context.push(AppRoutes.verification),
        ),
      ] else if (!card.isOn) ...[
        const KIconFacts(
          facts: [
            (icon: Icons.public_rounded, label: 'লিংক পেলে যে কেউ দেখবে'),
            (icon: Icons.phone_disabled_outlined, label: 'ফোন নম্বর থাকে না'),
            (icon: Icons.power_settings_new_rounded, label: 'যখন খুশি বন্ধ'),
          ],
        ),
        const SizedBox(height: KSpacing.lg),
        _PhotoSwitch(card: card, onChanged: _busy ? null : _setPhoto),
        const SizedBox(height: KSpacing.md),
        KPrimaryButton(
          icon: Icons.qr_code_2_rounded,
          label: 'কার্ড চালু করুন',
          isLoading: _busy,
          onPressed: () => _change(active: true),
        ),
      ] else ...[
        _PhotoSwitch(card: card, onChanged: _busy ? null : _setPhoto),
        SwitchListTile(
          key: const ValueKey('card-active'),
          secondary: const Icon(Icons.qr_code_2_rounded),
          title: const KLocalizedText('কার্ড চালু'),
          subtitle: const KLocalizedText('বন্ধ করলে এই QR আর কাজ করবে না'),
          value: true,
          onChanged: _busy ? null : (_) => _turnOff(),
        ),
        ListTile(
          leading: const Icon(Icons.visibility_outlined),
          title: const KLocalizedText('এ মাসে দেখা হয়েছে'),
          subtitle: const KLocalizedText('পাতাটা নিজে দেখুন'),
          trailing: Text(
            KFormat.count(context, card.viewsThisMonth),
            style: Theme.of(context).textTheme.titleLarge,
          ),
          onTap: () => launchUrl(
            Uri.parse(card.url!),
            mode: LaunchMode.externalApplication,
          ),
        ),
        const SizedBox(height: KSpacing.md),
        KPrimaryButton(
          icon: Icons.share_rounded,
          label: 'পোস্টার শেয়ার করুন',
          isLoading: _busy || photoLoading,
          onPressed: () => _share(
            WorkCardPoster(texts: texts, photo: image),
            WorkCardPoster.size,
            'kaaj-poster.png',
          ),
        ),
        const SizedBox(height: KSpacing.sm),
        OutlinedButton.icon(
          onPressed: _busy || photoLoading
              ? null
              : () => _share(
                  WorkCardFace(texts: texts, photo: image),
                  WorkCardFace.size,
                  'kaaj-card.png',
                ),
          icon: const Icon(Icons.badge_outlined),
          label: const KLocalizedText('কার্ডের ছবি নিন'),
        ),
      ],
    ];
  }

  Future<void> _setPhoto(bool value) => _change(showPhoto: value);

  Future<void> _change({bool? active, bool? showPhoto}) => _run(
    () => ref
        .read(workCardProvider.notifier)
        .change(active: active, showPhoto: showPhoto),
    'বদলানো যায়নি। আবার চেষ্টা করুন।',
  );

  Future<void> _share(Widget picture, ui.Size size, String name) {
    final view = View.of(context);
    return _run(() async {
      final bytes = await widgetToPng(view, picture, size: size, pixelRatio: 2);
      await ref.read(fileSharerProvider)(bytes, name, 'image/png');
    }, 'ছবি তৈরি করা যায়নি। আবার চেষ্টা করুন।');
  }

  Future<void> _run(Future<void> Function() action, String problem) async {
    setState(() => _busy = true);
    try {
      await action();
    } on Object catch (error) {
      if (mounted) showFailureSnack(context, error, problem);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  /// Asked first: printed and shared codes stop for good.
  Future<void> _turnOff() async {
    final sure = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const KLocalizedText('কার্ড বন্ধ করবেন?'),
        content: const KLocalizedText(
          'আগে পাঠানো বা ছাপানো QR আর কাজ করবে না। আবার চালু করলে নতুন QR পাবেন।',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialogContext, false),
            child: const KLocalizedText('ফিরুন'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(dialogContext, true),
            child: const KLocalizedText('বন্ধ করুন'),
          ),
        ],
      ),
    );
    if ((sure ?? false) && mounted) await _change(active: false);
  }
}

class _PhotoSwitch extends StatelessWidget {
  const _PhotoSwitch({required this.card, required this.onChanged});

  final WorkCard card;
  final ValueChanged<bool>? onChanged;

  @override
  Widget build(BuildContext context) => SwitchListTile(
    key: const ValueKey('card-photo'),
    secondary: const Icon(Icons.account_box_outlined),
    title: const KLocalizedText('ছবি দেখাও'),
    subtitle: card.showPhoto && card.photoUrl == null
        ? Text(KaajLocalizations.text(context, 'প্রোফাইলে এখনো ছবি নেই'))
        : null,
    value: card.showPhoto,
    onChanged: onChanged,
  );
}
