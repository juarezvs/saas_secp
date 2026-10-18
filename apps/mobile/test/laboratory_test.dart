import 'package:flutter_test/flutter_test.dart';
import 'package:secp_mobile/main_lab.dart';

void main() {
  test('laboratory navigation stays within the configured HTTPS origin', () {
    final base = Uri.parse('https://172.19.6.25:3443');
    expect(
      isLabNavigationAllowed('$base/face-mobile/teste-presenca', base),
      isTrue,
    );
    expect(
      isLabNavigationAllowed('$base/login?callbackUrl=%2Fface-mobile', base),
      isTrue,
    );
    for (final other in [
      'http://172.19.6.25:3443/login',
      'https://172.19.6.25/login',
      'https://other.test/login',
      'https://user@172.19.6.25:3443/login',
      'javascript:alert(1)',
      'file:///etc/passwd',
      'intent://camera',
    ]) {
      expect(isLabNavigationAllowed(other, base), isFalse, reason: other);
    }
  });
}
