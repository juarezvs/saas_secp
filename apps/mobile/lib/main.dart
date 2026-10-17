import 'dart:convert';
import 'dart:async';

import 'package:flutter/material.dart';

import 'api.dart';
import 'security.dart';
import 'sync.dart';
import 'capture.dart';
import 'capture_file.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(const SecpMobile());
}

class SecpMobile extends StatelessWidget {
  const SecpMobile({super.key});
  @override
  Widget build(BuildContext context) => MaterialApp(
    title: 'SECP Mobile',
    debugShowCheckedModeBanner: false,
    theme: ThemeData(
      colorScheme: ColorScheme.fromSeed(seedColor: const Color(0xff15396d)),
      useMaterial3: true,
    ),
    home: const Home(),
  );
}

class Home extends StatefulWidget {
  const Home({super.key});
  @override
  State<Home> createState() => _HomeState();
}

class _HomeState extends State<Home> with WidgetsBindingObserver {
  final url = TextEditingController(
    text: const String.fromEnvironment('API_BASE_URL'),
  );
  final registration = TextEditingController();
  final password = TextEditingController();
  SecpApi? api;
  Map<String, dynamic>? bootstrap;
  bool busy = false;
  String message = 'Configure o endereço HTTPS fornecido pelo NUTEC.';
  int pending = 0;
  Timer? retryTimer;
  int retrySeconds = 30;
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    restore();
  }

  @override
  void dispose() {
    retryTimer?.cancel();
    WidgetsBinding.instance.removeObserver(this);
    url.dispose();
    registration.dispose();
    password.dispose();
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state != AppLifecycleState.resumed) retryTimer?.cancel();
    if (state == AppLifecycleState.resumed && api != null) refresh();
  }

  Future<void> restore() async {
    await sweepCaptures();
    final saved = await DeviceSecurity.storage.read(key: 'apiBase');
    if (saved != null && mounted) url.text = saved;
    final token = await DeviceSecurity.storage.read(key: 'accessToken');
    if (token != null && saved != null) {
      api = SecpApi(saved);
      await refresh();
    }
  }

  Future<void> refresh() async {
    if (api == null || busy) return;
    setState(() => busy = true);
    try {
      final device = await api!.request('device');
      if (device['status'] != 'APPROVED') {
        setState(
          () => message =
              'Dispositivo ${device['status']}. Aguarde autorização da administração.',
        );
        return;
      }
      final data = await api!.request('bootstrap');
      final events = await PendingQueue().sync(api!);
      retryTimer?.cancel();
      retrySeconds = 30;
      if (!mounted) return;
      setState(() {
        bootstrap = data;
        pending = events
            .where(
              (e) =>
                  e['localState'] != 'CONFIRMED' &&
                  e['localState'] != 'REJECTED',
            )
            .length;
        message =
            'Sincronização concluída. Consulte os resultados das tentativas.';
      });
    } catch (e) {
      retryTimer?.cancel();
      retryTimer = Timer(Duration(seconds: retrySeconds), () {
        if (mounted) refresh();
      });
      retrySeconds = (retrySeconds * 2).clamp(30, 300);
      if (mounted) {
        setState(() => message = 'Conexão ou autorização indisponível: $e');
      }
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> login() async {
    final platform = Theme.of(context).platform == TargetPlatform.iOS
        ? 'IOS'
        : 'ANDROID';
    setState(() => busy = true);
    try {
      final next = SecpApi(url.text.trim());
      final security = DeviceSecurity();
      final result = await next.request(
        'auth/login',
        data: {
          'matricula': registration.text.trim(),
          'senha': password.text,
          'name': 'SECP Mobile',
          'platform': platform,
          'publicKey': await security.publicKey(),
          'clock': await security.clock(),
        },
      );
      password.clear();
      await next.saveTokens(result);
      await DeviceSecurity.storage.write(
        key: 'anchor',
        value: jsonEncode(result['anchor']),
      );
      await DeviceSecurity.storage.write(
        key: 'deviceId',
        value: result['deviceId'],
      );
      await DeviceSecurity.storage.write(
        key: 'apiBase',
        value: url.text.trim(),
      );
      api = next;
      if (mounted) {
        setState(() {
          busy = false;
          message = 'Dispositivo ${result['deviceStatus']}.';
        });
      }
      await refresh();
    } catch (e) {
      password.clear();
      if (mounted) setState(() => message = 'Acesso não concluído: $e');
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> showData(String title, String route) async {
    try {
      final result = await api!.request(route);
      if (!mounted) return;
      final values =
          (result['marks'] ??
                  result['events'] ??
                  result['days'] ??
                  result['notifications'] ??
                  [])
              as List;
      Navigator.of(context).push(
        MaterialPageRoute(
          builder: (_) => Scaffold(
            appBar: AppBar(title: Text(title)),
            body: values.isEmpty
                ? const Center(child: Text('Nenhum registro disponível.'))
                : ListView.builder(
                    itemCount: values.length,
                    itemBuilder: (_, i) {
                      final row = values[i] as Map;
                      return ListTile(
                        title: Text(
                          '${row['tipo'] ?? row['state'] ?? row['resultado'] ?? row['titulo'] ?? ''}',
                        ),
                        subtitle: Text(
                          '${row['dataHora'] ?? row['capturedAt'] ?? row['dataReferencia'] ?? row['criadoEm'] ?? ''}\n${row['reason'] ?? row['mensagem'] ?? (row['minutosTrabalhados'] == null ? '' : '${row['minutosTrabalhados']} minutos trabalhados')}',
                        ),
                      );
                    },
                  ),
          ),
        ),
      );
    } catch (e) {
      if (mounted) setState(() => message = 'Consulta indisponível: $e');
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(
      title: const Text('SECP Mobile'),
      actions: [
        if (api != null)
          IconButton(
            tooltip: 'Sincronizar',
            onPressed: busy ? null : refresh,
            icon: const Icon(Icons.sync),
          ),
      ],
    ),
    body: SafeArea(
      child: ListView(
        padding: const EdgeInsets.all(20),
        children: [
          if (bootstrap == null) ...[
            const Text(
              'Acesso institucional',
              style: TextStyle(fontSize: 24, fontWeight: FontWeight.w600),
            ),
            TextField(
              controller: url,
              keyboardType: TextInputType.url,
              decoration: const InputDecoration(
                labelText: 'Endereço HTTPS institucional',
              ),
            ),
            TextField(
              controller: registration,
              decoration: const InputDecoration(labelText: 'Matrícula'),
              autocorrect: false,
            ),
            TextField(
              controller: password,
              obscureText: true,
              autocorrect: false,
              enableSuggestions: false,
              decoration: const InputDecoration(
                labelText: 'Senha institucional',
              ),
            ),
            const SizedBox(height: 16),
            FilledButton(
              onPressed: busy ? null : login,
              child: const Text('Entrar e vincular dispositivo'),
            ),
            if (api != null)
              OutlinedButton(
                onPressed: busy ? null : refresh,
                child: const Text('Consultar autorização do dispositivo'),
              ),
          ] else ...[
            Text(
              '${bootstrap!['identity']['name']}',
              style: const TextStyle(fontSize: 24, fontWeight: FontWeight.w600),
            ),
            Text('${bootstrap!['identity']['unidade']}'),
            const SizedBox(height: 12),
            Card(
              child: ListTile(
                leading: const Icon(Icons.fingerprint),
                title: Text('Biometria: ${bootstrap!['biometrics']['status']}'),
                subtitle: Text(
                  '$pending pendências de sincronização ou análise',
                ),
              ),
            ),
            FilledButton.icon(
              onPressed: busy
                  ? null
                  : () async {
                      await Navigator.of(context).push(
                        MaterialPageRoute(
                          builder: (_) =>
                              CaptureScreen(api: api!, bootstrap: bootstrap!),
                        ),
                      );
                      await refresh();
                    },
              icon: const Icon(Icons.face),
              label: const Text('Registrar meu ponto'),
            ),
            OutlinedButton(
              onPressed: () => Navigator.of(context).push(
                MaterialPageRoute(
                  builder: (_) => CaptureScreen(
                    api: api!,
                    bootstrap: bootstrap!,
                    enrollment: true,
                  ),
                ),
              ),
              child: const Text('Minha biometria'),
            ),
            ListTile(
              leading: const Icon(Icons.history),
              title: const Text('Marcações confirmadas'),
              onTap: () => showData('Marcações confirmadas', 'marks'),
            ),
            ListTile(
              leading: const Icon(Icons.calendar_month),
              title: const Text('Espelho de ponto'),
              onTap: () => showData('Espelho de ponto', 'espelho'),
            ),
            ListTile(
              leading: const Icon(Icons.notifications),
              title: const Text('Notificações'),
              onTap: () => showData('Notificações', 'notifications'),
            ),
            ListTile(
              leading: const Icon(Icons.sync),
              title: const Text('Sincronização e pendências'),
              onTap: () => showData('Sincronização', 'events'),
            ),
            ExpansionTile(
              title: const Text('Áreas autorizadas'),
              children: (bootstrap!['geofences'] as List)
                  .map<Widget>(
                    (g) => ListTile(
                      title: Text(g['name']),
                      subtitle: Text(
                        'Versão ${g['version']} · até ${g['validUntil']}',
                      ),
                    ),
                  )
                  .toList(),
            ),
            const ListTile(
              leading: Icon(Icons.wifi_off),
              title: Text('Operação offline indisponível'),
              subtitle: Text(
                'Depende de PAD local, integridade do dispositivo e autorização homologados. Tentativas sem confirmação não são ponto registrado.',
              ),
            ),
          ],
          const SizedBox(height: 16),
          if (busy) const LinearProgressIndicator(),
          Semantics(liveRegion: true, child: Text(message)),
          const SizedBox(height: 16),
          ExpansionTile(
            title: const Text('Ajuda e suporte'),
            children: const [
              Padding(
                padding: EdgeInsets.all(16),
                child: Text(
                  'Procure o NUTEC para autorizar o dispositivo, corrigir cadastro ou comunicar falhas. Não envie senha, imagens faciais ou chaves em chamados. A localização é solicitada somente durante a marcação. O horário e o tipo são validados pelo SECP.',
                ),
              ),
            ],
          ),
          if (api != null)
            TextButton(
              onPressed: busy
                  ? null
                  : () async {
                      try {
                        await api!.logout();
                      } finally {
                        if (mounted) {
                          setState(() {
                            api = null;
                            bootstrap = null;
                            message = 'Sessão encerrada.';
                          });
                        }
                      }
                    },
              child: const Text('Sair'),
            ),
        ],
      ),
    ),
  );
}
