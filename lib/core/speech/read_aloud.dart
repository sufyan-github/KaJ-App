import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_tts/flutter_tts.dart';

/// Reads a page to somebody who would rather listen, with the voice the
/// phone already has. Many phones have no Bangla voice; there it is not
/// offered at all.
class ReadAloud {
  final _voice = FlutterTts();

  static const _voices = {
    'bn': ['bn-BD', 'bn-IN', 'bn'],
    'en': ['en-GB', 'en-US', 'en'],
  };

  Future<String?> voiceFor(String languageCode) async {
    try {
      for (final voice in _voices[languageCode] ?? const <String>[]) {
        if (await _voice.isLanguageAvailable(voice) == true) return voice;
      }
    } on Object {
      // No speech on this device.
    }
    return null;
  }

  Future<void> say(String text, String voice) async {
    await _voice.stop();
    await _voice.setLanguage(voice);
    await _voice.setSpeechRate(.45);
    await _voice.speak(text);
  }

  Future<void> stop() async {
    try {
      await _voice.stop();
    } on Object {
      // Nothing was being said.
    }
  }
}

final readAloudProvider = Provider<ReadAloud>((ref) => ReadAloud());

final readingVoiceProvider = FutureProvider.family<String?, String>(
  (ref, language) => ref.watch(readAloudProvider).voiceFor(language),
);

/// Whether somebody on this device can listen in the app's language.
String? readingVoice(WidgetRef ref, BuildContext context) => ref
    .watch(readingVoiceProvider(Localizations.localeOf(context).languageCode))
    .valueOrNull;
