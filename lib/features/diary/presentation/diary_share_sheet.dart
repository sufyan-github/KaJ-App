import 'dart:ui' as ui;

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:pdf/pdf.dart';
import 'package:pdf/widgets.dart' as pw;
import 'package:share_plus/share_plus.dart';

import '../../../core/formatting/widget_png.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/widgets/k_localized_text.dart';
import '../../../core/widgets/k_primary_button.dart';
import '../../profile/presentation/controllers/me_provider.dart';
import '../domain/diary_models.dart';
import 'diary_statement.dart';

/// Hands a file to the phone's share menu. The person picks who gets it.
typedef FileSharer =
    Future<void> Function(Uint8List bytes, String name, String mimeType);

final fileSharerProvider = Provider<FileSharer>(
  (_) => (bytes, name, mimeType) async {
    await SharePlus.instance.share(
      ShareParams(
        files: [XFile.fromData(bytes, mimeType: mimeType)],
        // The name of in-memory data is ignored without this.
        fileNameOverrides: [name],
      ),
    );
  },
);

Future<void> showDiaryShare(
  BuildContext context, {
  required DateTime month,
  required DiaryMonth data,
}) => showModalBottomSheet<void>(
  context: context,
  showDragHandle: true,
  isScrollControlled: true,
  useSafeArea: true,
  builder: (_) => _ShareSheet(month: month, data: data),
);

/// An A4 PDF with one picture for each page.
Future<Uint8List> diaryPdf(ui.FlutterView view, List<Widget> pages) async {
  final pictures = [
    for (final page in pages)
      await widgetToPng(
        view,
        page,
        size: Size(PdfPageFormat.a4.width, PdfPageFormat.a4.height),
      ),
  ];
  // Compressing the pages takes long enough to freeze a slow phone.
  return compute(_writePdf, pictures);
}

Future<Uint8List> _writePdf(List<Uint8List> pictures) {
  final document = pw.Document(title: 'KAAJ', creator: 'KAAJ');
  for (final picture in pictures) {
    document.addPage(
      pw.Page(
        pageFormat: PdfPageFormat.a4,
        margin: pw.EdgeInsets.zero,
        build: (_) => pw.Image(pw.MemoryImage(picture), fit: pw.BoxFit.fill),
      ),
    );
  }
  return document.save();
}

class _ShareSheet extends ConsumerStatefulWidget {
  const _ShareSheet({required this.month, required this.data});

  final DiaryMonth data;
  final DateTime month;

  @override
  ConsumerState<_ShareSheet> createState() => _ShareSheetState();
}

class _ShareSheetState extends ConsumerState<_ShareSheet> {
  bool _busy = false;
  bool _failed = false;

  Future<void> _share(
    Future<Uint8List> Function(ui.FlutterView view) make,
    String name,
    String mimeType,
  ) async {
    setState(() {
      _busy = true;
      _failed = false;
    });
    try {
      final bytes = await make(View.of(context));
      await ref.read(fileSharerProvider)(bytes, name, mimeType);
    } on Object {
      if (mounted) setState(() => _failed = true);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final statement = DiaryStatement(
      context,
      month: widget.month,
      data: widget.data,
      personName: ref.watch(meProvider).valueOrNull?.displayName,
    );
    final picture = DiarySummaryPicture(statement: statement);
    return SingleChildScrollView(
      padding: const EdgeInsets.fromLTRB(
        KSpacing.lg,
        0,
        KSpacing.lg,
        KSpacing.lg,
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Center(
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 260),
              child: ClipRRect(
                borderRadius: BorderRadius.circular(KRadius.md),
                // The picture has one fixed size; the phone's text size
                // must not push it apart.
                child: MediaQuery.withNoTextScaling(
                  child: FittedBox(child: picture),
                ),
              ),
            ),
          ),
          const SizedBox(height: KSpacing.lg),
          KPrimaryButton(
            icon: Icons.image_outlined,
            label: 'ছবি শেয়ার করুন',
            isLoading: _busy,
            onPressed: () => _share(
              (view) =>
                  widgetToPng(view, picture, size: DiarySummaryPicture.size),
              '${statement.fileName}.png',
              'image/png',
            ),
          ),
          const SizedBox(height: KSpacing.sm),
          OutlinedButton.icon(
            onPressed: _busy
                ? null
                : () => _share(
                    (view) => diaryPdf(view, statement.pages()),
                    '${statement.fileName}.pdf',
                    'application/pdf',
                  ),
            icon: const Icon(Icons.picture_as_pdf_outlined),
            label: const KLocalizedText('পুরো তালিকা, PDF'),
          ),
          const SizedBox(height: KSpacing.sm),
          Semantics(
            liveRegion: _failed,
            child: KLocalizedText(
              _failed
                  ? 'ফাইল তৈরি করা যায়নি। আবার চেষ্টা করুন।'
                  : 'ছবিতে কারও নাম থাকে না। PDF-এ সব কাজের নাম থাকে।',
              textAlign: TextAlign.center,
              style: TextStyle(
                color: _failed ? KColors.danger : KColors.textSecondary,
              ),
            ),
          ),
        ],
      ),
    );
  }
}
