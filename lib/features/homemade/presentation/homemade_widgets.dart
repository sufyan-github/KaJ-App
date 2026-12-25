import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/errors/failure_copy.dart';
import '../../../core/formatting/kaaj_format.dart';
import '../../../core/localization/kaaj_localizations.dart';
import '../../../core/routing/app_router.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/widgets/k_localized_text.dart';
import '../../../core/widgets/k_network_image.dart';
import '../../catalog/presentation/category_icon.dart';
import '../domain/homemade_models.dart';
import 'homemade_providers.dart';

/// "2 piece", with the unit an administrator wrote.
String quantityText(BuildContext context, int quantity, String unit) =>
    '${KFormat.count(context, quantity)} '
    '${KaajLocalizations.text(context, unit)}';

String unitPriceText(BuildContext context, HomemadeProduct product) =>
    '${KFormat.money(context, product.price)} '
    '/${KaajLocalizations.text(context, product.unit)}';

/// "5 days" for how long one order takes.
String daysText(BuildContext context, int days) =>
    KaajLocalizations.isEnglish(context)
    ? '${KFormat.count(context, days)} ${days == 1 ? 'day' : 'days'}'
    : '${KFormat.count(context, days)} দিন';

/// For a guest who came by a link: nothing is behind the page, so the way on
/// is the page where they can look around. Null leaves the usual arrow.
Widget? guestHomeButton(BuildContext context, {required bool isGuest}) =>
    isGuest && !context.canPop()
    ? IconButton(
        key: const ValueKey('guest-home'),
        tooltip: KaajLocalizations.text(context, 'হোম'),
        onPressed: () => context.go(AppRoutes.browse),
        icon: const Icon(Icons.home_outlined),
      )
    : null;

/// The product's first photo, or the picture of its kind.
class HomemadePicture extends StatelessWidget {
  const HomemadePicture({
    required this.url,
    required this.icon,
    this.width,
    this.height,
    this.radius = 0,
    super.key,
  });

  final double? height;
  final String? icon;
  final double radius;
  final String? url;
  final double? width;

  @override
  Widget build(BuildContext context) => ClipRRect(
    borderRadius: BorderRadius.circular(radius),
    child: SizedBox(
      width: width,
      height: height,
      child: url == null || url!.isEmpty
          ? ColoredBox(
              color: categoryColor(icon).withValues(alpha: .13),
              child: Icon(
                categoryIcon(icon),
                color: categoryColor(icon),
                size: (height ?? 80) * .4,
              ),
            )
          : KNetworkImage(url: url!, width: width, height: height),
    ),
  );
}

/// A small word on a tint: "verified", "women buyers only".
class HomemadeMark extends StatelessWidget {
  const HomemadeMark({
    required this.icon,
    required this.label,
    this.color = KColors.primary,
    this.tint = KColors.surfaceAlt,
    super.key,
  });

  const HomemadeMark.womenOnly({super.key})
    : icon = Icons.shield_outlined,
      label = 'শুধু নারী ক্রেতা',
      color = const Color(0xFFB92C62),
      tint = const Color(0xFFFBE9F0);

  const HomemadeMark.verified({super.key})
    : icon = Icons.verified_outlined,
      label = 'যাচাই করা',
      color = KColors.primary,
      tint = KColors.surfaceAlt;

  const HomemadeMark.paused({super.key})
    : icon = Icons.pause_circle_outline,
      label = 'এখন অর্ডার বন্ধ',
      color = KColors.secondary,
      tint = KColors.softSecondary;

  final Color color;
  final IconData icon;
  final String label;
  final Color tint;

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 4),
    decoration: BoxDecoration(
      color: tint,
      borderRadius: BorderRadius.circular(9),
    ),
    child: Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Icon(icon, size: 15, color: color),
        const SizedBox(width: 4),
        Flexible(
          child: KLocalizedText(
            label,
            style: Theme.of(context).textTheme.labelMedium?.copyWith(
              color: color,
              fontWeight: FontWeight.w600,
            ),
          ),
        ),
      ],
    ),
  );
}

/// A product as a card: photo, name, area and price.
class HomemadeCard extends StatelessWidget {
  const HomemadeCard({required this.product, required this.onTap, super.key});

  final VoidCallback onTap;
  final HomemadeProduct product;

  @override
  Widget build(BuildContext context) {
    final style = Theme.of(context).textTheme;
    final language = Localizations.localeOf(context).languageCode;
    return Material(
      color: KColors.surface,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(KRadius.lg),
        side: const BorderSide(color: KColors.border),
      ),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        key: ValueKey('homemade-${product.id}'),
        onTap: onTap,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            HomemadePicture(
              url: product.photos.firstOrNull?.url,
              icon: product.kindIcon,
              height: 112,
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(11, 8, 11, 11),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    product.title,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: style.titleSmall,
                  ),
                  Text(
                    product.area.nameFor(language),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: style.bodySmall,
                  ),
                  Text(
                    unitPriceText(context, product),
                    style: style.titleSmall?.copyWith(color: KColors.primary),
                  ),
                  if (product.womenBuyersOnly || product.isPaused) ...[
                    const SizedBox(height: 6),
                    if (product.isPaused)
                      const HomemadeMark.paused()
                    else
                      const HomemadeMark.womenOnly(),
                  ],
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// Cards in as many columns as fit, as tall as they need to be.
class HomemadeCardGrid extends StatelessWidget {
  const HomemadeCardGrid({
    required this.products,
    required this.onOpen,
    super.key,
  });

  final ValueChanged<HomemadeProduct> onOpen;
  final List<HomemadeProduct> products;

  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, constraints) {
      final scale = MediaQuery.textScalerOf(context).scale(16) / 16;
      final columns = (constraints.maxWidth / (150 * scale)).floor().clamp(
        1,
        4,
      );
      return Column(
        children: [
          for (var start = 0; start < products.length; start += columns)
            Padding(
              padding: EdgeInsets.only(top: start == 0 ? 0 : 11),
              child: IntrinsicHeight(
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    for (var i = start; i < start + columns; i++) ...[
                      if (i > start) const SizedBox(width: 11),
                      Expanded(
                        child: i < products.length
                            ? HomemadeCard(
                                product: products[i],
                                onTap: () => onOpen(products[i]),
                              )
                            : const SizedBox.shrink(),
                      ),
                    ],
                  ],
                ),
              ),
            ),
        ],
      );
    },
  );
}

/// Photos uploaded for a product or an order: the ids to send with it.
class PhotoField extends ConsumerStatefulWidget {
  const PhotoField({
    required this.most,
    required this.onChanged,
    this.initial = const [],
    this.note,
    super.key,
  });

  final List<HomemadePhoto> initial;
  final int most;
  final String? note;

  /// The ids in order, and whether an upload is still running.
  final void Function(List<String> ids, {required bool isUploading}) onChanged;

  @override
  ConsumerState<PhotoField> createState() => _PhotoFieldState();
}

class _PhotoFieldState extends ConsumerState<PhotoField> {
  late final List<({String id, String? url, Uint8List? bytes})> _photos = [
    for (final photo in widget.initial)
      (id: photo.id, url: photo.url, bytes: null),
  ];
  int _uploading = 0;

  void _changed() {
    setState(() {});
    widget.onChanged([
      for (final photo in _photos) photo.id,
    ], isUploading: _uploading > 0);
  }

  Future<void> _add() async {
    final left = widget.most - _photos.length - _uploading;
    if (left <= 0) return;
    try {
      final picked = await ref.read(homemadePhotoPickerProvider)(left);
      if (picked.isEmpty || !mounted) return;
      _uploading += picked.length;
      _changed();
      for (final bytes in picked) {
        try {
          final id = await ref.read(homemadePhotoUploaderProvider)(bytes);
          if (!mounted) return;
          _photos.add((id: id, url: null, bytes: bytes));
        } finally {
          _uploading -= 1;
          if (mounted) _changed();
        }
      }
    } on Object catch (error) {
      // What had not started when one failed does not start any more.
      _uploading = 0;
      if (!mounted) return;
      _changed();
      showFailureSnack(context, error, 'ছবি আপলোড হয়নি। আবার চেষ্টা করুন।');
    }
  }

  @override
  Widget build(BuildContext context) {
    const size = 84.0;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Wrap(
          spacing: 9,
          runSpacing: 9,
          children: [
            for (final (index, photo) in _photos.indexed)
              Stack(
                children: [
                  ClipRRect(
                    borderRadius: BorderRadius.circular(14),
                    child: photo.bytes == null
                        ? KNetworkImage(
                            url: photo.url!,
                            width: size,
                            height: size,
                          )
                        : Image.memory(
                            photo.bytes!,
                            width: size,
                            height: size,
                            fit: BoxFit.cover,
                            cacheWidth: 252,
                          ),
                  ),
                  Positioned(
                    right: 0,
                    top: 0,
                    child: IconButton(
                      key: ValueKey('photo-remove-$index'),
                      style: IconButton.styleFrom(
                        backgroundColor: KColors.surface,
                        minimumSize: const Size.square(30),
                        padding: EdgeInsets.zero,
                      ),
                      tooltip: KaajLocalizations.text(context, 'ছবি সরান'),
                      onPressed: () {
                        _photos.removeAt(index);
                        _changed();
                      },
                      icon: const Icon(Icons.close_rounded, size: 18),
                    ),
                  ),
                ],
              ),
            if (_uploading > 0)
              const SizedBox.square(
                dimension: size,
                child: Center(child: CircularProgressIndicator()),
              )
            else if (_photos.length < widget.most)
              Material(
                color: KColors.surface,
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(14),
                  side: const BorderSide(color: KColors.primary),
                ),
                clipBehavior: Clip.antiAlias,
                child: InkWell(
                  key: const ValueKey('photo-add'),
                  onTap: _add,
                  child: ConstrainedBox(
                    constraints: const BoxConstraints(
                      minWidth: size,
                      minHeight: size,
                    ),
                    child: Padding(
                      padding: const EdgeInsets.all(8),
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          const Icon(
                            Icons.add_a_photo_outlined,
                            color: KColors.primary,
                          ),
                          const SizedBox(height: 4),
                          KLocalizedText(
                            'ছবি দিন',
                            style: Theme.of(context).textTheme.labelMedium
                                ?.copyWith(color: KColors.primary),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
              ),
          ],
        ),
        if (widget.note case final note?)
          Padding(
            padding: const EdgeInsets.only(top: 6),
            child: KLocalizedText(
              note,
              style: Theme.of(context).textTheme.bodySmall,
            ),
          ),
      ],
    );
  }
}

/// A day to choose, shown like the other fields.
class DayField extends StatelessWidget {
  const DayField({
    required this.label,
    required this.day,
    required this.onChanged,
    this.last = const Duration(days: 180),
    super.key,
  });

  final DateTime day;
  final String label;
  final Duration last;
  final ValueChanged<DateTime> onChanged;

  @override
  Widget build(BuildContext context) => Material(
    color: KColors.surface,
    shape: RoundedRectangleBorder(
      borderRadius: BorderRadius.circular(13),
      side: const BorderSide(color: KColors.border),
    ),
    clipBehavior: Clip.antiAlias,
    child: InkWell(
      onTap: () async {
        final now = DateTime.now();
        final chosen = await showDatePicker(
          context: context,
          firstDate: now,
          lastDate: now.add(last),
          initialDate: day.isBefore(now) ? now : day,
        );
        if (chosen != null) onChanged(chosen);
      },
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 9),
        child: Row(
          children: [
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  KLocalizedText(
                    label,
                    style: Theme.of(context).textTheme.bodySmall,
                  ),
                  Text(
                    KFormat.weekdayAndDay(context, day),
                    style: Theme.of(context).textTheme.titleSmall,
                  ),
                ],
              ),
            ),
            const Icon(Icons.event_outlined, color: KColors.textSecondary),
          ],
        ),
      ),
    ),
  );
}

/// The buttons under a page, above the phone's own bar.
class HomemadeBottomBar extends StatelessWidget {
  const HomemadeBottomBar({required this.children, super.key});

  final List<Widget> children;

  @override
  Widget build(BuildContext context) => DecoratedBox(
    decoration: const BoxDecoration(
      color: KColors.surface,
      border: Border(top: BorderSide(color: KColors.border)),
    ),
    child: SafeArea(
      top: false,
      child: Center(
        heightFactor: 1,
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 640),
          child: Padding(
            padding: const EdgeInsets.all(KSpacing.md),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: children,
            ),
          ),
        ),
      ),
    ),
  );
}

/// The page's contents, no wider than is good to read.
class HomemadePage extends StatelessWidget {
  const HomemadePage({required this.children, this.onRefresh, super.key});

  final List<Widget> children;
  final Future<void> Function()? onRefresh;

  @override
  Widget build(BuildContext context) {
    final list = ListView(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: const EdgeInsets.all(KSpacing.md),
      children: children,
    );
    return Align(
      alignment: Alignment.topCenter,
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 640),
        child: onRefresh == null
            ? list
            : RefreshIndicator(onRefresh: onRefresh!, child: list),
      ),
    );
  }
}

/// Asks before something that cannot be taken back; the answer is what was
/// typed, or null when the person went back.
Future<String?> askReason(
  BuildContext context, {
  required String title,
  required String message,
  required String confirm,
  bool isRequired = false,
}) => showDialog<String>(
  context: context,
  builder: (_) => _ReasonDialog(
    title: title,
    message: message,
    confirm: confirm,
    isRequired: isRequired,
  ),
);

class _ReasonDialog extends StatefulWidget {
  const _ReasonDialog({
    required this.title,
    required this.message,
    required this.confirm,
    required this.isRequired,
  });

  final String confirm;
  final bool isRequired;
  final String message;
  final String title;

  @override
  State<_ReasonDialog> createState() => _ReasonDialogState();
}

class _ReasonDialogState extends State<_ReasonDialog> {
  final _reason = TextEditingController();

  @override
  void dispose() {
    _reason.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AlertDialog(
    scrollable: true,
    title: KLocalizedText(widget.title),
    content: Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        KLocalizedText(widget.message),
        const SizedBox(height: KSpacing.md),
        TextField(
          controller: _reason,
          maxLength: 300,
          minLines: 1,
          maxLines: 3,
          onChanged: widget.isRequired ? (_) => setState(() {}) : null,
          decoration: InputDecoration(
            labelText: KaajLocalizations.text(
              context,
              widget.isRequired ? 'কী হয়েছে, লিখুন' : 'কারণ (ঐচ্ছিক)',
            ),
          ),
        ),
      ],
    ),
    actions: [
      TextButton(
        onPressed: () => Navigator.pop(context),
        child: const KLocalizedText('ফিরে যাই'),
      ),
      FilledButton(
        key: const ValueKey('reason-confirm'),
        style: FilledButton.styleFrom(minimumSize: const Size(0, 44)),
        onPressed: widget.isRequired && _reason.text.trim().length < 5
            ? null
            : () => Navigator.pop(context, _reason.text.trim()),
        child: KLocalizedText(widget.confirm),
      ),
    ],
  );
}
