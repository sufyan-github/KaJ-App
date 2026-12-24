import 'dart:ui' as ui;

import 'package:barcode/barcode.dart';
import 'package:flutter/material.dart';

import '../../../core/formatting/kaaj_format.dart';
import '../../../core/localization/kaaj_localizations.dart';
import '../domain/work_card.dart';

const _green = Color(0xFF076943);
const _deepGreen = Color(0xFF04452B);
const _orange = Color(0xFFFF9A45);
const _onOrange = Color(0xFF241302);
const _white = Color(0xFFFFFFFF);

typedef CardFact = ({IconData? icon, String value, String label});

/// Every word on the card, worked out while the app's language is at hand:
/// the shared pictures are drawn outside the widget tree.
class WorkCardTexts {
  WorkCardTexts(BuildContext context, WorkCard card)
    : name = card.displayName,
      url = card.url,
      work = _pick(context, card.work),
      area = _pick(context, card.area),
      verified = card.isVerified
          ? KaajLocalizations.text(context, 'পরিচয় যাচাই করা')
          : null,
      scan = KaajLocalizations.text(
        context,
        'স্ক্যান করে মিলিয়ে নিন, তারপর ডাকুন',
      ),
      facts = [
        (
          icon: null,
          value: KFormat.count(context, card.completedJobs),
          label: KaajLocalizations.text(context, 'কাজ শেষ'),
        ),
        if (card.rating case final rating?)
          (
            icon: Icons.star_rounded,
            value: KFormat.count(context, double.parse(rating)),
            label: KaajLocalizations.text(context, 'রেটিং'),
          )
        else
          (
            icon: null,
            value: KaajLocalizations.text(context, 'নতুন'),
            label: KaajLocalizations.text(context, 'রেটিং হয়নি'),
          ),
        if (card.certificates > 0)
          (
            icon: null,
            value: KFormat.count(context, card.certificates),
            label: KaajLocalizations.text(context, 'সার্টিফিকেট'),
          ),
      ];

  static String? _pick(BuildContext context, CardName? name) {
    if (name == null) return null;
    final value = KaajLocalizations.isEnglish(context) ? name.en : name.bn;
    return value.trim().isEmpty ? null : value;
  }

  final String? area;
  final List<CardFact> facts;
  final String name;
  final String scan;
  final String? url;
  final String? verified;
  final String? work;
}

const _text = TextStyle(
  fontFamily: 'HindSiliguri',
  color: _white,
  fontSize: 22,
  height: 1.35,
  decoration: TextDecoration.none,
);

/// The ID card, the shape of a bank card.
class WorkCardFace extends StatelessWidget {
  const WorkCardFace({required this.texts, this.photo, super.key});

  static const size = Size(640, 404);

  final ui.Image? photo;
  final WorkCardTexts texts;

  @override
  Widget build(BuildContext context) => SizedBox.fromSize(
    size: size,
    child: DefaultTextStyle(
      style: _text,
      child: DecoratedBox(
        decoration: const BoxDecoration(
          gradient: LinearGradient(
            begin: Alignment.topLeft,
            end: Alignment.bottomRight,
            colors: [Color(0xFF0A7A4E), _deepGreen],
          ),
        ),
        child: CustomPaint(
          painter: const _Waves(),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Expanded(
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(32, 22, 32, 18),
                  child: Column(
                    children: [
                      Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          const Text(
                            'KAAJ',
                            style: TextStyle(
                              fontSize: 38,
                              fontWeight: FontWeight.w700,
                              height: 1.2,
                            ),
                          ),
                          if (texts.verified case final verified?)
                            _Verified(text: verified),
                        ],
                      ),
                      const SizedBox(height: 16),
                      Expanded(
                        child: Row(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            _Photo(
                              photo: photo,
                              name: texts.name,
                              size: const Size(164, 196),
                            ),
                            const SizedBox(width: 24),
                            Expanded(child: _Who(texts: texts, nameSize: 42)),
                            const SizedBox(width: 16),
                            _Qr(url: texts.url, side: 146),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
              ),
              ColoredBox(
                color: _orange,
                child: Padding(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 32,
                    vertical: 12,
                  ),
                  child: Row(
                    children: [
                      for (final fact in texts.facts)
                        Expanded(
                          child: _Fact(
                            fact: fact,
                            valueSize: 34,
                            valueColor: _onOrange,
                            labelColor: _onOrange,
                          ),
                        ),
                    ],
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    ),
  );
}

/// The upright picture for WhatsApp and stories.
class WorkCardPoster extends StatelessWidget {
  const WorkCardPoster({required this.texts, this.photo, super.key});

  static const size = Size(540, 900);

  final ui.Image? photo;
  final WorkCardTexts texts;

  @override
  Widget build(BuildContext context) => SizedBox.fromSize(
    size: size,
    child: DefaultTextStyle(
      style: _text.copyWith(fontSize: 26),
      child: ColoredBox(
        color: _green,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            SizedBox(
              height: 410,
              child: Stack(
                fit: StackFit.expand,
                children: [
                  ColoredBox(
                    color: _orange,
                    child: photo == null
                        ? _Initial(name: texts.name, fontSize: 210)
                        : RawImage(
                            image: photo,
                            fit: BoxFit.cover,
                            alignment: const Alignment(0, -.4),
                            filterQuality: FilterQuality.medium,
                          ),
                  ),
                  Positioned(
                    left: 28,
                    top: 24,
                    child: DecoratedBox(
                      decoration: BoxDecoration(
                        color: _white,
                        borderRadius: BorderRadius.circular(12),
                      ),
                      child: const Padding(
                        padding: EdgeInsets.symmetric(
                          horizontal: 14,
                          vertical: 2,
                        ),
                        child: Text(
                          'KAAJ',
                          style: TextStyle(
                            color: _green,
                            fontSize: 34,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            ),
            Expanded(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(32, 20, 32, 28),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    _Who(texts: texts, nameSize: 56, oneLine: true),
                    if (texts.verified case final verified?) ...[
                      const SizedBox(height: 10),
                      _Verified(text: verified),
                    ],
                    const SizedBox(height: 14),
                    Row(
                      children: [
                        for (final fact in texts.facts)
                          Expanded(
                            child: _Fact(
                              fact: fact,
                              valueSize: 42,
                              valueColor: const Color(0xFFFFC08A),
                              labelColor: _white,
                            ),
                          ),
                      ],
                    ),
                    const Spacer(),
                    Row(
                      children: [
                        _Qr(url: texts.url, side: 132),
                        const SizedBox(width: 22),
                        Expanded(child: Text(texts.scan)),
                      ],
                    ),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    ),
  );
}

class _Who extends StatelessWidget {
  const _Who({
    required this.texts,
    required this.nameSize,
    this.oneLine = false,
  });

  final double nameSize;
  final bool oneLine;
  final WorkCardTexts texts;

  @override
  Widget build(BuildContext context) {
    final about = [?texts.work, ?texts.area];
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      mainAxisSize: MainAxisSize.min,
      children: [
        // A long name gets smaller instead of losing its end.
        FittedBox(
          fit: BoxFit.scaleDown,
          child: Text(
            texts.name,
            maxLines: 1,
            style: TextStyle(
              fontSize: nameSize,
              fontWeight: FontWeight.w700,
              height: 1.25,
            ),
          ),
        ),
        for (final line in oneLine ? [about.join(', ')] : about)
          Text(line, maxLines: 2, overflow: TextOverflow.ellipsis),
      ],
    );
  }
}

class _Verified extends StatelessWidget {
  const _Verified({required this.text});

  final String text;

  @override
  Widget build(BuildContext context) => DecoratedBox(
    decoration: BoxDecoration(
      color: _white,
      borderRadius: BorderRadius.circular(99),
    ),
    child: Padding(
      padding: const EdgeInsets.fromLTRB(12, 5, 18, 5),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          const Icon(Icons.verified_rounded, color: _green, size: 24),
          const SizedBox(width: 6),
          Text(
            text,
            style: const TextStyle(
              color: _green,
              fontSize: 21,
              fontWeight: FontWeight.w600,
            ),
          ),
        ],
      ),
    ),
  );
}

class _Fact extends StatelessWidget {
  const _Fact({
    required this.fact,
    required this.valueSize,
    required this.valueColor,
    required this.labelColor,
  });

  final CardFact fact;
  final Color labelColor;
  final Color valueColor;
  final double valueSize;

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    mainAxisSize: MainAxisSize.min,
    children: [
      FittedBox(
        fit: BoxFit.scaleDown,
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            // The app's font has no star.
            if (fact.icon case final icon?)
              Icon(icon, color: valueColor, size: valueSize),
            Text(
              fact.value,
              maxLines: 1,
              style: TextStyle(
                color: valueColor,
                fontSize: valueSize,
                fontWeight: FontWeight.w700,
                height: 1.15,
              ),
            ),
          ],
        ),
      ),
      Text(fact.label, maxLines: 1, style: TextStyle(color: labelColor)),
    ],
  );
}

class _Photo extends StatelessWidget {
  const _Photo({required this.photo, required this.name, required this.size});

  final String name;
  final ui.Image? photo;
  final Size size;

  @override
  Widget build(BuildContext context) => Container(
    width: size.width,
    height: size.height,
    decoration: BoxDecoration(
      color: const Color(0xFFCFE9DC),
      borderRadius: BorderRadius.circular(16),
      border: Border.all(color: _white, width: 4),
    ),
    clipBehavior: Clip.antiAlias,
    child: photo == null
        ? _Initial(name: name, fontSize: 84)
        : RawImage(
            image: photo,
            fit: BoxFit.cover,
            filterQuality: FilterQuality.medium,
          ),
  );
}

class _Initial extends StatelessWidget {
  const _Initial({required this.name, required this.fontSize});

  final double fontSize;
  final String name;

  @override
  Widget build(BuildContext context) => Center(
    child: Text(
      name.trim().characters.take(1).toString(),
      style: TextStyle(
        color: _deepGreen,
        fontSize: fontSize,
        fontWeight: FontWeight.w700,
        height: 1.2,
      ),
    ),
  );
}

/// The code to scan, or a lock while the card is off.
class _Qr extends StatelessWidget {
  const _Qr({required this.url, required this.side});

  final double side;
  final String? url;

  @override
  Widget build(BuildContext context) => Container(
    width: side,
    height: side,
    padding: const EdgeInsets.all(10),
    decoration: BoxDecoration(
      color: _white,
      borderRadius: BorderRadius.circular(12),
    ),
    child: url == null
        ? const Icon(Icons.lock_outline_rounded, color: _green, size: 48)
        : CustomPaint(painter: _QrPainter(url!)),
  );
}

class _QrPainter extends CustomPainter {
  const _QrPainter(this.url);

  final String url;

  @override
  void paint(Canvas canvas, Size size) {
    // Without smoothing no hairlines show between the squares.
    final ink = Paint()
      ..color = const Color(0xFF07150E)
      ..isAntiAlias = false;
    final marks = Barcode.qrCode(
      errorCorrectLevel: BarcodeQRCorrectionLevel.medium,
    ).make(url, width: size.width, height: size.height);
    for (final mark in marks) {
      if (mark is BarcodeBar && mark.black) {
        canvas.drawRect(
          Rect.fromLTWH(mark.left, mark.top, mark.width, mark.height),
          ink,
        );
      }
    }
  }

  @override
  bool shouldRepaint(_QrPainter oldDelegate) => oldDelegate.url != url;
}

/// Faint lines like the ones on printed ID cards.
class _Waves extends CustomPainter {
  const _Waves();

  @override
  void paint(Canvas canvas, Size size) {
    final line = Paint()
      ..color = const Color(0x17FFFFFF)
      ..style = PaintingStyle.stroke
      ..strokeWidth = 2;
    canvas.clipRect(Offset.zero & size);
    for (var i = 0; i < 11; i++) {
      canvas.drawPath(
        Path()
          ..moveTo(-20, 40.0 + i * 30)
          ..cubicTo(140, -60.0 + i * 34, 340, 200.0 + i * 18, 680, 10 + i * 32),
        line,
      );
    }
  }

  @override
  bool shouldRepaint(_Waves oldDelegate) => false;
}
