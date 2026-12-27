import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

/// App-wide tokens of the light design approved on 25 December 2026. Every
/// text colour here reads at 4.5:1 or better on the background, the surface
/// and the tint.
abstract final class KColors {
  static const primary = Color(0xFF076943);
  static const primaryLight = Color(0xFF065437);
  static const primaryDark = Color(0xFF065437);
  static const onPrimary = Color(0xFFFFFFFF);
  static const secondary = Color(0xFFA84D08);
  static const softSecondary = Color(0xFFFFF1E2);
  static const success = Color(0xFF0A7A4E);
  static const warning = Color(0xFFA85400);
  static const danger = Color(0xFFC62828);
  static const info = Color(0xFF1F5FBF);
  static const background = Color(0xFFF7F9F7);
  static const surface = Color(0xFFFFFFFF);
  static const surfaceAlt = Color(0xFFE3F3EA);
  static const border = Color(0xFFD9E3DC);
  static const textPrimary = Color(0xFF14231B);
  static const textSecondary = Color(0xFF55665C);
}

abstract final class KSpacing {
  static const xs = 4.0;
  static const sm = 8.0;
  static const md = 16.0;
  static const lg = 24.0;
  static const xl = 32.0;
  static const xxl = 48.0;
}

abstract final class KRadius {
  static const xs = 4.0;
  static const sm = 8.0;
  static const md = 12.0;
  static const lg = 16.0;
  static const pill = 999.0;
}

ThemeData buildAppTheme() {
  const scheme = ColorScheme.light(
    primary: KColors.primary,
    onPrimary: KColors.onPrimary,
    primaryContainer: KColors.surfaceAlt,
    onPrimaryContainer: KColors.primaryLight,
    secondary: KColors.secondary,
    onSecondary: KColors.onPrimary,
    secondaryContainer: KColors.surfaceAlt,
    onSecondaryContainer: KColors.primaryDark,
    error: KColors.danger,
    onError: KColors.onPrimary,
    surface: KColors.surface,
    onSurface: KColors.textPrimary,
    outline: KColors.border,
    outlineVariant: KColors.border,
  );

  final base = ThemeData(
    useMaterial3: true,
    brightness: Brightness.light,
    colorScheme: scheme,
    scaffoldBackgroundColor: KColors.background,
    fontFamily: 'HindSiliguri',
    visualDensity: VisualDensity.standard,
  );
  final textTheme = base.textTheme.apply(
    bodyColor: KColors.textPrimary,
    displayColor: KColors.textPrimary,
    fontFamily: 'HindSiliguri',
  );
  const border = BorderSide(color: KColors.border);
  const inputRadius = BorderRadius.all(Radius.circular(KRadius.md));

  return base.copyWith(
    scaffoldBackgroundColor: KColors.background,
    canvasColor: KColors.background,
    splashColor: KColors.primary.withValues(alpha: .10),
    highlightColor: KColors.primary.withValues(alpha: .06),
    focusColor: KColors.primary.withValues(alpha: .12),
    // The styles below name no font, so without apply() the phone would pick
    // its own for nearly all text.
    textTheme: textTheme
        .copyWith(
          displayLarge: const TextStyle(
            fontSize: 30,
            height: 1.18,
            fontWeight: FontWeight.w600,
            letterSpacing: -.3,
          ),
          headlineSmall: const TextStyle(
            fontSize: 22,
            height: 1.24,
            fontWeight: FontWeight.w600,
          ),
          titleLarge: const TextStyle(
            fontSize: 21,
            height: 1.3,
            fontWeight: FontWeight.w600,
          ),
          titleMedium: const TextStyle(
            fontSize: 17,
            height: 1.35,
            fontWeight: FontWeight.w600,
          ),
          titleSmall: const TextStyle(
            fontSize: 14,
            height: 1.35,
            fontWeight: FontWeight.w600,
          ),
          bodyLarge: const TextStyle(fontSize: 16, height: 1.45),
          bodyMedium: const TextStyle(fontSize: 14, height: 1.45),
          labelLarge: const TextStyle(
            fontSize: 14,
            height: 1.25,
            fontWeight: FontWeight.w600,
          ),
          labelMedium: const TextStyle(
            fontSize: 12,
            height: 1.25,
            fontWeight: FontWeight.w500,
          ),
        )
        .apply(
          bodyColor: KColors.textPrimary,
          displayColor: KColors.textPrimary,
          fontFamily: 'HindSiliguri',
        )
        // apply() recolours every style, so the quiet one comes after it.
        .copyWith(
          bodySmall: const TextStyle(
            fontSize: 12,
            height: 1.4,
            color: KColors.textSecondary,
            fontFamily: 'HindSiliguri',
          ),
        ),
    appBarTheme: const AppBarTheme(
      backgroundColor: KColors.background,
      foregroundColor: KColors.textPrimary,
      surfaceTintColor: Colors.transparent,
      elevation: 0,
      scrolledUnderElevation: 0,
      centerTitle: true,
      systemOverlayStyle: SystemUiOverlayStyle(
        statusBarColor: Colors.transparent,
        statusBarIconBrightness: Brightness.dark,
        statusBarBrightness: Brightness.light,
        systemNavigationBarColor: KColors.background,
        systemNavigationBarIconBrightness: Brightness.dark,
      ),
      titleTextStyle: TextStyle(
        color: KColors.textPrimary,
        fontFamily: 'HindSiliguri',
        fontSize: 18,
        height: 1.25,
        fontWeight: FontWeight.w600,
      ),
    ),
    cardTheme: const CardThemeData(
      elevation: 0,
      color: KColors.surface,
      surfaceTintColor: Colors.transparent,
      margin: EdgeInsets.zero,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.all(Radius.circular(KRadius.lg)),
        side: border,
      ),
    ),
    dividerTheme: const DividerThemeData(
      color: KColors.border,
      thickness: 1,
      space: 1,
    ),
    inputDecorationTheme: const InputDecorationTheme(
      filled: true,
      fillColor: KColors.surface,
      labelStyle: TextStyle(color: KColors.textSecondary),
      floatingLabelStyle: TextStyle(
        color: KColors.primary,
        fontWeight: FontWeight.w500,
      ),
      hintStyle: TextStyle(color: KColors.textSecondary),
      helperStyle: TextStyle(color: KColors.textSecondary),
      errorStyle: TextStyle(color: KColors.danger, height: 1.25),
      prefixIconColor: KColors.textSecondary,
      suffixIconColor: KColors.textSecondary,
      iconColor: KColors.textSecondary,
      border: OutlineInputBorder(borderRadius: inputRadius, borderSide: border),
      enabledBorder: OutlineInputBorder(
        borderRadius: inputRadius,
        borderSide: border,
      ),
      disabledBorder: OutlineInputBorder(
        borderRadius: inputRadius,
        borderSide: border,
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: inputRadius,
        borderSide: BorderSide(color: KColors.primary, width: 1.5),
      ),
      errorBorder: OutlineInputBorder(
        borderRadius: inputRadius,
        borderSide: BorderSide(color: KColors.danger),
      ),
      focusedErrorBorder: OutlineInputBorder(
        borderRadius: inputRadius,
        borderSide: BorderSide(color: KColors.danger, width: 1.5),
      ),
      contentPadding: EdgeInsets.symmetric(horizontal: 14, vertical: 14),
    ),
    textSelectionTheme: const TextSelectionThemeData(
      cursorColor: KColors.primary,
      selectionColor: Color(0x40076943),
      selectionHandleColor: KColors.primary,
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        backgroundColor: KColors.primary,
        foregroundColor: KColors.onPrimary,
        disabledBackgroundColor: KColors.border,
        disabledForegroundColor: KColors.textSecondary,
        minimumSize: const Size.fromHeight(50),
        padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 12),
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(KRadius.md),
        ),
        textStyle: const TextStyle(
          fontFamily: 'HindSiliguri',
          fontSize: 15,
          fontWeight: FontWeight.w600,
        ),
      ),
    ),
    elevatedButtonTheme: ElevatedButtonThemeData(
      style: ElevatedButton.styleFrom(
        elevation: 0,
        backgroundColor: KColors.primary,
        foregroundColor: KColors.onPrimary,
        disabledBackgroundColor: KColors.border,
        disabledForegroundColor: KColors.textSecondary,
        minimumSize: const Size.fromHeight(50),
        padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 12),
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(KRadius.md),
        ),
        textStyle: const TextStyle(
          fontFamily: 'HindSiliguri',
          fontSize: 15,
          fontWeight: FontWeight.w600,
        ),
      ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        foregroundColor: KColors.primary,
        minimumSize: const Size.fromHeight(50),
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 11),
        side: const BorderSide(color: KColors.primary),
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(KRadius.md),
        ),
        textStyle: const TextStyle(
          fontFamily: 'HindSiliguri',
          fontSize: 15,
          fontWeight: FontWeight.w600,
        ),
      ),
    ),
    textButtonTheme: TextButtonThemeData(
      style: TextButton.styleFrom(
        foregroundColor: KColors.primary,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(KRadius.sm),
        ),
        textStyle: const TextStyle(
          fontFamily: 'HindSiliguri',
          fontWeight: FontWeight.w600,
        ),
      ),
    ),
    iconButtonTheme: IconButtonThemeData(
      style: IconButton.styleFrom(
        foregroundColor: KColors.textPrimary,
        highlightColor: KColors.primary.withValues(alpha: .10),
      ),
    ),
    floatingActionButtonTheme: const FloatingActionButtonThemeData(
      elevation: 2,
      backgroundColor: KColors.primary,
      foregroundColor: KColors.onPrimary,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.all(Radius.circular(KRadius.lg)),
      ),
    ),
    chipTheme: base.chipTheme.copyWith(
      backgroundColor: KColors.surfaceAlt,
      selectedColor: KColors.primary,
      secondarySelectedColor: KColors.primary,
      disabledColor: KColors.border,
      // Dark words on the dark green of a chosen chip cannot be read.
      labelStyle: TextStyle(
        fontFamily: 'HindSiliguri',
        color: WidgetStateColor.resolveWith(
          (states) => states.contains(WidgetState.selected)
              ? KColors.onPrimary
              : KColors.textPrimary,
        ),
      ),
      secondaryLabelStyle: const TextStyle(
        fontFamily: 'HindSiliguri',
        color: KColors.onPrimary,
      ),
      side: const BorderSide(color: KColors.border),
      shape: const StadiumBorder(),
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      // The colour says it; a tick would cover the chip's own picture.
      showCheckmark: false,
    ),
    listTileTheme: const ListTileThemeData(
      iconColor: KColors.primary,
      textColor: KColors.textPrimary,
      contentPadding: EdgeInsets.symmetric(horizontal: 14, vertical: 2),
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.all(Radius.circular(KRadius.md)),
      ),
      titleTextStyle: TextStyle(
        color: KColors.textPrimary,
        fontFamily: 'HindSiliguri',
        fontSize: 15,
        fontWeight: FontWeight.w600,
      ),
      subtitleTextStyle: TextStyle(
        color: KColors.textSecondary,
        fontFamily: 'HindSiliguri',
        fontSize: 13,
        height: 1.35,
      ),
    ),
    bottomSheetTheme: const BottomSheetThemeData(
      backgroundColor: KColors.surface,
      surfaceTintColor: Colors.transparent,
      modalBackgroundColor: KColors.surface,
      modalBarrierColor: Color(0x8014231B),
      showDragHandle: true,
      dragHandleColor: KColors.border,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(22)),
      ),
    ),
    dialogTheme: const DialogThemeData(
      elevation: 8,
      backgroundColor: KColors.surface,
      surfaceTintColor: Colors.transparent,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.all(Radius.circular(KRadius.lg)),
        side: border,
      ),
    ),
    snackBarTheme: const SnackBarThemeData(
      behavior: SnackBarBehavior.floating,
      backgroundColor: KColors.surfaceAlt,
      actionTextColor: KColors.primary,
      contentTextStyle: TextStyle(
        color: KColors.textPrimary,
        fontFamily: 'HindSiliguri',
      ),
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.all(Radius.circular(KRadius.md)),
        side: border,
      ),
    ),
    navigationBarTheme: NavigationBarThemeData(
      height: 68,
      elevation: 0,
      backgroundColor: KColors.surface,
      indicatorColor: KColors.surfaceAlt,
      // Words under the icons: an icon alone does not say where it goes.
      labelBehavior: NavigationDestinationLabelBehavior.alwaysShow,
      labelTextStyle: WidgetStateTextStyle.resolveWith(_navigationLabel),
      iconTheme: WidgetStateProperty.resolveWith(
        (states) => IconThemeData(
          color: states.contains(WidgetState.selected)
              ? KColors.primary
              : KColors.textSecondary,
          size: 24,
        ),
      ),
    ),
    checkboxTheme: CheckboxThemeData(
      fillColor: WidgetStateProperty.resolveWith(
        (states) => states.contains(WidgetState.selected)
            ? KColors.primary
            : Colors.transparent,
      ),
      checkColor: const WidgetStatePropertyAll(KColors.onPrimary),
      side: const BorderSide(color: KColors.textSecondary, width: 1.5),
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(KRadius.xs),
      ),
    ),
    radioTheme: const RadioThemeData(
      fillColor: WidgetStatePropertyAll(KColors.primary),
    ),
    switchTheme: SwitchThemeData(
      thumbColor: WidgetStateProperty.resolveWith(
        (states) => states.contains(WidgetState.selected)
            ? KColors.onPrimary
            : KColors.textSecondary,
      ),
      trackColor: WidgetStateProperty.resolveWith(
        (states) => states.contains(WidgetState.selected)
            ? KColors.primary
            : KColors.border,
      ),
    ),
    progressIndicatorTheme: const ProgressIndicatorThemeData(
      color: KColors.primary,
      linearTrackColor: KColors.border,
      circularTrackColor: KColors.border,
    ),
  );
}

TextStyle _navigationLabel(Set<WidgetState> states) => TextStyle(
  fontFamily: 'HindSiliguri',
  fontSize: 12,
  height: 1.2,
  overflow: TextOverflow.ellipsis,
  fontWeight: states.contains(WidgetState.selected)
      ? FontWeight.w600
      : FontWeight.w500,
  color: states.contains(WidgetState.selected)
      ? KColors.primary
      : KColors.textSecondary,
);
