import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:secp_mobile/api.dart';
import 'package:secp_mobile/sync.dart';

class TestApi extends SecpApi {
  final List<Map<String, dynamic>> receipts;
  bool posted = false;
  TestApi(this.receipts) : super('https://example.test');
  @override
  Future<Map<String, dynamic>> request(
    String path, {
    Map<String, dynamic>? data,
    bool retry = true,
  }) async {
    if (path == 'events') return {'events': receipts};
    posted = true;
    return {
      'results': (data!['events'] as List)
          .map((e) => {'eventId': e['eventId'], 'state': 'CONFIRMED'})
          .toList(),
    };
  }
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  setUp(() => FlutterSecureStorage.setMockInitialValues({}));
  test(
    'terminal receipts do not permanently fill the protected queue',
    () async {
      FlutterSecureStorage.setMockInitialValues({
        'pending-events-v1': jsonEncode(
          List.generate(
            100,
            (i) => {'eventId': '$i', 'localState': 'CONFIRMED'},
          ),
        ),
      });
      final queue = PendingQueue();
      await queue.add({'eventId': 'new', 'signature': 'test-only'});
      final values = await queue.read();
      expect(values.length, 100);
      expect(values.last['eventId'], 'new');
    },
  );
  test(
    'concurrent additions from different queue instances are not lost',
    () async {
      await Future.wait([
        PendingQueue().add({'eventId': 'one'}),
        PendingQueue().add({'eventId': 'two'}),
      ]);
      expect((await PendingQueue().read()).map((e) => e['eventId']).toSet(), {
        'one',
        'two',
      });
    },
  );
  test('a lost confirmation reconciles from central receipts and removes location/signature', () async {
    final queue = PendingQueue();
    await queue.add({
      'eventId': 'one',
      'signature': 'test-only',
      'location': {'latitude': 0},
    });
    final api = TestApi([
      {'id': 'one', 'state': 'CONFIRMED'},
    ]);
    final result = await queue.sync(api);
    expect(result.single['localState'], 'CONFIRMED');
    expect(result.single.containsKey('signature'), false);
    expect(result.single.containsKey('location'), false);
    expect(api.posted, false);
  });
}
