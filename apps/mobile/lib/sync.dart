import 'dart:convert';

import 'api.dart';
import 'security.dart';

const offlineMessage =
    'Marcação armazenada neste dispositivo. Aguardando sincronização e validação pelo SECP.';

class PendingQueue {
  static const _key = 'pending-events-v1';
  static Future<void> _tail = Future<void>.value();
  Future<T> _locked<T>(Future<T> Function() action) {
    final result = _tail.then((_) => action());
    _tail = result.then<void>((_) {}, onError: (Object _, StackTrace _) {});
    return result;
  }

  bool _syncing = false;
  Map<String, dynamic> _receipt(Map<String, dynamic> e) =>
      ['CONFIRMED', 'REJECTED', 'REVIEW'].contains(e['localState'])
      ? {
          'eventId': e['eventId'],
          'localState': e['localState'],
          'capturedAt': e['capturedAt'],
        }
      : e;
  Future<List<Map<String, dynamic>>> read() async {
    final raw = await DeviceSecurity.storage.read(key: _key);
    return raw == null
        ? []
        : (jsonDecode(raw) as List)
              .map((v) => Map<String, dynamic>.from(v))
              .toList();
  }

  Future<void> add(Map<String, dynamic> envelope) => _locked(() async {
    final events = await read();
    if (events.any((v) => v['eventId'] == envelope['eventId'])) return;
    final active = events
        .where((e) => !['CONFIRMED', 'REJECTED'].contains(e['localState']))
        .length;
    if (active >= 100) throw SecpException('PENDING_QUEUE_FULL');
    while (events.length >= 100) {
      final index = events.indexWhere(
        (e) => ['CONFIRMED', 'REJECTED'].contains(e['localState']),
      );
      if (index < 0) throw SecpException('PENDING_QUEUE_FULL');
      events.removeAt(index);
    }
    events.add({...envelope, 'localState': 'PENDING'});
    await DeviceSecurity.storage.write(key: _key, value: jsonEncode(events));
  });

  Future<List<Map<String, dynamic>>> sync(SecpApi api) => _locked(() async {
    if (_syncing) return [];
    _syncing = true;
    try {
      final events = await read();
      final received = await api.request('events');
      for (final r in received['events'] as List) {
        final index = events.indexWhere((e) => e['eventId'] == r['id']);
        if (index >= 0) events[index]['localState'] = r['state'];
      }
      final pending = events
          .where(
            (e) =>
                e['localState'] == 'PENDING' ||
                e['localState'] == 'VALIDATING' ||
                e['localState'] == 'RECEIVED' ||
                e['localState'] == 'TEMPORARY_ERROR',
          )
          .take(25)
          .toList();
      if (pending.isEmpty) {
        final receipts = events.map(_receipt).toList();
        await DeviceSecurity.storage.write(
          key: _key,
          value: jsonEncode(receipts),
        );
        return receipts;
      }
      final result = await api.request(
        'sync',
        data: {
          'events': pending.map((e) {
            final copy = {...e};
            copy.remove('localState');
            return copy;
          }).toList(),
        },
      );
      for (final r in (result['results'] as List)) {
        final index = events.indexWhere((e) => e['eventId'] == r['eventId']);
        if (index >= 0) events[index]['localState'] = r['state'];
      }
      // Keep terminal outcomes as minimal receipts; never retain capture images in the queue.
      final minimized = events.map(_receipt).toList();
      await DeviceSecurity.storage.write(
        key: _key,
        value: jsonEncode(minimized.take(100).toList()),
      );
      return minimized;
    } finally {
      _syncing = false;
    }
  });
}
