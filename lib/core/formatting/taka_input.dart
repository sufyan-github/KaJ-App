/// Whole taka as somebody typed them, with Bangla or Latin digits and with
/// or without commas: `১,৫০০` is 1500. Null when it is not an amount.
int? parseTaka(String? typed) {
  final latin = (typed ?? '')
      .replaceAll(RegExp(r'[,\s৳]'), '')
      .replaceAllMapped(
        RegExp('[০-৯]'),
        (match) => '${match[0]!.codeUnitAt(0) - 0x09E6}',
      );
  return int.tryParse(latin);
}
