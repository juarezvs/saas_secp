import 'dart:typed_data';

import 'package:flutter_test/flutter_test.dart';
import 'package:secp_mobile/security.dart';
import 'package:secp_mobile/api.dart';

void main() {
  test('canonical JSON matches central sorted-key fixture', () {
    expect(
      canonicalJson({
        'b': 2,
        'a': {'z': true, 'a': 1},
      }),
      '{"a":{"a":1,"z":true},"b":2}',
    );
    expect(
      canonicalJson({'latitude': -3.0, 'longitude': -60.125}),
      '{"latitude":-3,"longitude":-60.125}',
    );
    expect(() => canonicalJson(double.nan), throwsFormatException);
  });
  test('DER P256 signature becomes fixed 64-byte P1363', () {
    final result = derToP1363(Uint8List.fromList([0x30, 6, 2, 1, 1, 2, 1, 2]));
    expect(result.length, 64);
    expect(result[31], 1);
    expect(result[63], 2);
    expect(() => derToP1363(Uint8List(8)), throwsFormatException);
  });
  test('institutional API always uses HTTPS and no embedded credentials', () {
    expect(() => SecpApi('http://localhost:3000'), throwsFormatException);
    expect(
      () => SecpApi('https://user:password@example.test'),
      throwsFormatException,
    );
    expect(() => SecpApi('https://example.test/extra'), throwsFormatException);
    expect(SecpApi('https://example.test').base.host, 'example.test');
  });
}
