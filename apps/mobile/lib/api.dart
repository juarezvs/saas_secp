import 'dart:convert';

import 'package:http/http.dart' as http;

import 'security.dart';

class SecpApi {
  final Uri base;
  final http.Client client;
  Future<void>? _refreshing;
  SecpApi(String url, {http.Client? client})
    : base = Uri.parse(url),
      client = client ?? http.Client() {
    if (base.scheme != 'https' ||
        base.host.isEmpty ||
        base.userInfo.isNotEmpty ||
        base.query.isNotEmpty ||
        base.path != '') {
      throw const FormatException(
        'Configure um endereço HTTPS institucional, sem caminho.',
      );
    }
  }
  Future<Map<String, dynamic>> request(
    String path, {
    Map<String, dynamic>? data,
    bool retry = true,
  }) async {
    final token = await DeviceSecurity.storage.read(key: 'accessToken');
    final uri = base.resolve('/api/mobile/v1/$path');
    final headers = {
      'Content-Type': 'application/json',
      if (token != null) 'Authorization': 'Bearer $token',
    };
    final response =
        await (data == null
                ? client.get(uri, headers: headers)
                : client.post(uri, headers: headers, body: jsonEncode(data)))
            .timeout(const Duration(seconds: 25));
    if (response.statusCode == 401 &&
        retry &&
        path != 'auth/login' &&
        path != 'auth/refresh') {
      final current = await DeviceSecurity.storage.read(key: 'accessToken');
      if (current == token) {
        _refreshing ??= _refreshTokens();
        try {
          await _refreshing;
        } finally {
          _refreshing = null;
        }
      }
      return request(path, data: data, retry: false);
    }
    final result = jsonDecode(response.body) as Map<String, dynamic>;
    if (response.statusCode >= 400) {
      throw SecpException(result['error'] as String? ?? 'SERVICE_UNAVAILABLE');
    }
    return result;
  }

  Future<void> _refreshTokens() async {
    final refresh = await DeviceSecurity.storage.read(key: 'refreshToken');
    if (refresh == null) throw SecpException('SESSION_EXPIRED');
    final result = await request(
      'auth/refresh',
      data: {'refreshToken': refresh},
      retry: false,
    );
    await saveTokens(result);
  }

  Future<void> saveTokens(Map<String, dynamic> result) async {
    await DeviceSecurity.storage.write(
      key: 'accessToken',
      value: result['accessToken'],
    );
    await DeviceSecurity.storage.write(
      key: 'refreshToken',
      value: result['refreshToken'],
    );
  }

  Future<void> logout() async {
    try {
      await request('auth/logout', data: {});
    } finally {
      await DeviceSecurity.storage.delete(key: 'accessToken');
      await DeviceSecurity.storage.delete(key: 'refreshToken');
    }
  }
}

class SecpException implements Exception {
  final String code;
  SecpException(this.code);
  @override
  String toString() => code;
}
