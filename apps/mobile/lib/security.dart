import 'dart:convert';

import 'package:flutter/services.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

class DeviceSecurity {
  static const _channel = MethodChannel('br.jus.trf1.secp/device');
  static const storage = FlutterSecureStorage(
    iOptions: IOSOptions(
      accessibility: KeychainAccessibility.unlocked_this_device,
      synchronizable: false,
    ),
  );
  Future<String> publicKey() async =>
      (await _channel.invokeMethod<String>('publicKey'))!;
  Future<Map<String, dynamic>> clock() async => Map<String, dynamic>.from(
    (await _channel.invokeMapMethod<String, dynamic>('clock'))!,
  );
  Future<String> sign(String payload) async {
    final der = base64Decode(
      (await _channel.invokeMethod<String>('sign', {'payload': payload}))!,
    );
    return base64UrlEncode(derToP1363(der)).replaceAll('=', '');
  }
}

Uint8List derToP1363(Uint8List der) {
  if (der.length < 8 || der.length > 72 || der[0] != 0x30 || der[2] != 0x02) {
    throw const FormatException('Invalid EC signature');
  }
  final rLength = der[3];
  final sOffset = 4 + rLength;
  if (sOffset + 2 >= der.length || der[sOffset] != 0x02) {
    throw const FormatException('Invalid EC signature');
  }
  final sLength = der[sOffset + 1];
  if (sOffset + 2 + sLength != der.length) {
    throw const FormatException('Invalid EC signature');
  }
  List<int> scalar(List<int> bytes) {
    if (bytes.length == 33 && bytes.first == 0) bytes = bytes.sublist(1);
    if (bytes.isEmpty || bytes.length > 32) {
      throw const FormatException('Invalid EC scalar');
    }
    return [...List.filled(32 - bytes.length, 0), ...bytes];
  }

  return Uint8List.fromList([
    ...scalar(der.sublist(4, sOffset)),
    ...scalar(der.sublist(sOffset + 2)),
  ]);
}

String canonicalJson(dynamic value) {
  if (value is Map) {
    final keys = value.keys.cast<String>().toList()..sort();
    return '{${keys.map((k) => '${jsonEncode(k)}:${canonicalJson(value[k])}').join(',')}}';
  }
  if (value is List) return '[${value.map(canonicalJson).join(',')}]';
  if (value is double) {
    if (!value.isFinite) throw const FormatException('Non-finite number');
    if (value == value.truncateToDouble() && value.abs() < 1e21) {
      return value.toInt().toString();
    }
    return jsonEncode(value)
        .replaceFirst('.0e', 'e')
        .replaceAll(RegExp(r'e-0'), 'e-');
  }
  return jsonEncode(value);
}
