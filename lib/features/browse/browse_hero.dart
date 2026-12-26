import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../core/theme/app_theme.dart';
import '../../core/widgets/k_localized_text.dart';
import '../../core/widgets/language_menu.dart';

/// The top of the front page: six kinds of work in pictures, what KAAJ is
/// for, and the two ways in: looking for work, or for a person to do it.
class BrowseHero extends StatelessWidget {
  const BrowseHero({
    required this.onFindWork,
    required this.onFindPeople,
    required this.onLogin,
    this.isWide = false,
    super.key,
  });

  /// All six pictures in one row, and the words at the left.
  final bool isWide;
  final VoidCallback onFindPeople;
  final VoidCallback onFindWork;
  final VoidCallback onLogin;

  static const pageWidth = 1120.0;
  static const _shape = RoundedRectangleBorder(
    borderRadius: BorderRadius.all(Radius.circular(KRadius.md)),
  );
  static const _shade = Color(0xFF04301F);

  @override
  Widget build(BuildContext context) {
    final words = Theme.of(context).textTheme.displayLarge?.copyWith(
      color: Colors.white,
      fontSize: isWide ? 34 : 28,
      height: 1.25,
      fontWeight: FontWeight.w700,
    );
    // In line with the page below, which is at most this wide.
    final room = MediaQuery.sizeOf(context).width;
    final side = room > pageWidth
        ? (room - pageWidth) / 2 + KSpacing.md
        : KSpacing.md;
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.light,
      child: Stack(
        children: [
          Positioned.fill(child: _Pictures(perRow: isWide ? 6 : 3)),
          const Positioned.fill(
            child: DecoratedBox(
              decoration: BoxDecoration(
                gradient: LinearGradient(
                  begin: Alignment.topCenter,
                  end: Alignment.bottomCenter,
                  colors: [
                    Color(0xB004301F),
                    Color(0x2204301F),
                    Color(0xA804301F),
                    Color(0xF804301F),
                  ],
                  stops: [0, .28, .56, 1],
                ),
              ),
            ),
          ),
          ConstrainedBox(
            constraints: const BoxConstraints(minHeight: 392),
            child: Padding(
              padding: EdgeInsets.fromLTRB(
                side,
                MediaQuery.paddingOf(context).top + 10,
                side,
                18,
              ),
              child: Column(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  _Bar(onLogin: onLogin),
                  Padding(
                    padding: const EdgeInsets.only(top: 40),
                    child: ConstrainedBox(
                      constraints: const BoxConstraints(maxWidth: 480),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          Semantics(
                            header: true,
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.stretch,
                              children: [
                                KLocalizedText('কাজ লাগবে?', style: words),
                                KLocalizedText(
                                  'কাজের মানুষ লাগবে?',
                                  style: words,
                                ),
                              ],
                            ),
                          ),
                          const SizedBox(height: 4),
                          KLocalizedText(
                            'রাজশাহীতে সব ধরনের কাজ, এক অ্যাপে।',
                            style: Theme.of(context).textTheme.bodyLarge
                                ?.copyWith(color: const Color(0xFFDDF0E6)),
                          ),
                          const SizedBox(height: 14),
                          _doors(),
                        ],
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _doors() {
    const size = Size(0, 48);
    const padding = EdgeInsets.symmetric(horizontal: 8);
    return Row(
      children: [
        Expanded(
          child: FilledButton(
            key: const ValueKey('browse-find-work'),
            style: FilledButton.styleFrom(
              backgroundColor: Colors.white,
              foregroundColor: KColors.primary,
              minimumSize: size,
              padding: padding,
              shape: _shape,
            ),
            onPressed: onFindWork,
            child: const KLocalizedText(
              'কাজ খুঁজি',
              textAlign: TextAlign.center,
            ),
          ),
        ),
        const SizedBox(width: 10),
        Expanded(
          child: OutlinedButton(
            key: const ValueKey('browse-find-people'),
            style: OutlinedButton.styleFrom(
              backgroundColor: _shade.withValues(alpha: .45),
              foregroundColor: Colors.white,
              side: const BorderSide(color: Colors.white, width: 1.5),
              minimumSize: size,
              padding: padding,
              shape: _shape,
            ),
            onPressed: onFindPeople,
            child: const KLocalizedText(
              'মানুষ খুঁজি',
              textAlign: TextAlign.center,
            ),
          ),
        ),
      ],
    );
  }
}

/// The name, the language and the way in for those who have an account.
class _Bar extends StatelessWidget {
  const _Bar({required this.onLogin});

  final VoidCallback onLogin;

  @override
  Widget build(BuildContext context) => MediaQuery.withClampedTextScaling(
    // The bar has room for one short word, also beside large text.
    maxScaleFactor: 1.2,
    child: Row(
      children: [
        ClipRRect(
          borderRadius: BorderRadius.circular(10),
          child: Image.asset(
            'assets/images/logo.webp',
            width: 36,
            height: 36,
            excludeFromSemantics: true,
          ),
        ),
        const SizedBox(width: 10),
        Expanded(
          child: Text(
            'KAAJ',
            style: Theme.of(context).textTheme.titleLarge?.copyWith(
              color: Colors.white,
              fontWeight: FontWeight.w700,
            ),
          ),
        ),
        const IconTheme(
          data: IconThemeData(color: Colors.white),
          child: LanguageMenu(),
        ),
        const SizedBox(width: 4),
        // Solid white: an outline is lost on the pictures behind it.
        FilledButton.icon(
          key: const ValueKey('browse-login'),
          style: FilledButton.styleFrom(
            backgroundColor: Colors.white,
            foregroundColor: KColors.primary,
            minimumSize: const Size(64, 44),
            padding: const EdgeInsets.symmetric(horizontal: 16),
            elevation: 3,
            shadowColor: Colors.black54,
            shape: BrowseHero._shape,
          ),
          onPressed: onLogin,
          icon: const Icon(Icons.login_rounded, size: 20),
          label: const KLocalizedText(
            'লগইন',
            style: TextStyle(fontWeight: FontWeight.w700),
          ),
        ),
      ],
    ),
  );
}

/// Six kinds of work, so that a tutor, a mason and a developer each find
/// themselves.
class _Pictures extends StatelessWidget {
  const _Pictures({required this.perRow});

  final int perRow;

  static const _files = [
    'home',
    'construction',
    'digital',
    'tuition',
    'delivery',
    'electric',
  ];

  @override
  Widget build(BuildContext context) => ColoredBox(
    // Seen between the pictures, and while they load.
    color: KColors.primaryDark,
    child: Column(
      children: [
        for (var row = 0; row < _files.length; row += perRow) ...[
          if (row > 0) const SizedBox(height: 4),
          Expanded(
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                for (final (index, file)
                    in _files.skip(row).take(perRow).indexed) ...[
                  if (index > 0) const SizedBox(width: 4),
                  Expanded(
                    child: Image.asset(
                      'assets/images/welcome/$file.webp',
                      fit: BoxFit.cover,
                      alignment: const Alignment(0, -.4),
                      excludeFromSemantics: true,
                    ),
                  ),
                ],
              ],
            ),
          ),
        ],
      ],
    ),
  );
}

/// Keeps the phone's clock and battery readable: once the page moves, a dark
/// strip comes in behind them so that no words slide under them.
class BrowseStatusBar extends StatefulWidget {
  const BrowseStatusBar({required this.child, super.key});

  final Widget child;

  @override
  State<BrowseStatusBar> createState() => _BrowseStatusBarState();
}

class _BrowseStatusBarState extends State<BrowseStatusBar> {
  final _strength = ValueNotifier<double>(0);

  @override
  void dispose() {
    _strength.dispose();
    super.dispose();
  }

  bool _moved(ScrollNotification notification) {
    if (notification.metrics.axis == Axis.vertical) {
      _strength.value = (notification.metrics.pixels / 48).clamp(0, 1);
    }
    return false;
  }

  @override
  Widget build(BuildContext context) => Stack(
    children: [
      NotificationListener<ScrollNotification>(
        onNotification: _moved,
        child: widget.child,
      ),
      Positioned(
        top: 0,
        left: 0,
        right: 0,
        height: MediaQuery.paddingOf(context).top,
        child: IgnorePointer(
          child: AnnotatedRegion<SystemUiOverlayStyle>(
            value: SystemUiOverlayStyle.light,
            child: ValueListenableBuilder<double>(
              valueListenable: _strength,
              builder: (context, strength, _) => ColoredBox(
                key: const ValueKey('browse-status-strip'),
                color: BrowseHero._shade.withValues(alpha: strength),
              ),
            ),
          ),
        ),
      ),
    ],
  );
}
