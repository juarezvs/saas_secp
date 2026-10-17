import 'dart:io';
import 'dart:convert';

import 'security.dart';

Future<void> rememberCapture(String path) async {
  final paths = jsonDecode(
    await DeviceSecurity.storage.read(key: 'temporaryCaptures') ?? '[]',
  ) as List;
  if (!paths.contains(path)) paths.add(path);
  await DeviceSecurity.storage.write(
    key: 'temporaryCaptures',
    value: jsonEncode(paths),
  );
}

Future<void> sweepCaptures() async {
  final paths = jsonDecode(
    await DeviceSecurity.storage.read(key: 'temporaryCaptures') ?? '[]',
  ) as List;
  for (final path in paths) {
    await deleteCapture(path as String);
  }
}

Future<void> deleteCapture(String path) async {
  try {
    final file = File(path);
    if (await file.exists()) await file.delete();
    final paths = jsonDecode(
      await DeviceSecurity.storage.read(key: 'temporaryCaptures') ?? '[]',
    ) as List;
    paths.remove(path);
    await DeviceSecurity.storage.write(
      key: 'temporaryCaptures',
      value: jsonEncode(paths),
    );
  } catch (_) {
    /* Retention sweep on next launch is required if OS denies deletion. */
  }
}
