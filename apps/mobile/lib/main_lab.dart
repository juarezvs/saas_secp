import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:permission_handler/permission_handler.dart';
import 'package:webview_flutter/webview_flutter.dart';
import 'package:webview_flutter_android/webview_flutter_android.dart';

/// Separate test entrypoint: uses the authenticated web laboratory, not the
/// native marking API. No password or service token is embedded in the APK.
void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(
    MaterialApp(
      title: 'SECP Laboratório',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        colorSchemeSeed: const Color(0xff15396d),
        useMaterial3: true,
      ),
      home: const Laboratory(),
    ),
  );
}

bool isLabNavigationAllowed(String value, Uri base) {
  final uri = Uri.tryParse(value);
  return uri != null &&
      uri.scheme == 'https' &&
      uri.origin == base.origin &&
      uri.userInfo.isEmpty;
}

class Laboratory extends StatefulWidget {
  const Laboratory({super.key});
  @override
  State<Laboratory> createState() => _LaboratoryState();
}

class _LaboratoryState extends State<Laboratory> with WidgetsBindingObserver {
  static const voice = MethodChannel('br.jus.trf1.secp/lab-voice');
  static final base = Uri.parse(const String.fromEnvironment('LAB_BASE_URL'));
  WebViewController? web;
  bool opening = false;
  String? error;

  Future<void> voiceMessage(JavaScriptMessage message) async {
    final controller = web;
    if (controller == null || message.message.length > 240) return;
    final current = await controller.currentUrl();
    if (current == null ||
        !isLabNavigationAllowed(current, base) ||
        Uri.parse(current).path != '/face-mobile/teste-presenca') {
      return;
    }
    try {
      final payload = jsonDecode(message.message);
      if (payload is! Map<String, dynamic>) return;
      if (payload['action'] == 'stop') {
        await voice.invokeMethod<void>('stop');
        return;
      }
      final id = payload['id'];
      final command = payload['command'];
      if (payload['action'] != 'speak' ||
          id is! String ||
          !RegExp(r'^[a-zA-Z0-9-]{1,60}$').hasMatch(id) ||
          !const [
            'READY',
            'FRONT',
            'LEFT',
            'RIGHT',
            'RETURN',
          ].contains(command)) {
        return;
      }
      bool spoken;
      try {
        spoken =
            await voice
                .invokeMethod<bool>('speak', {'command': command})
                .timeout(const Duration(seconds: 5)) ??
            false;
      } catch (_) {
        spoken = false;
      }
      if (mounted &&
          web == controller &&
          await controller.currentUrl() == current) {
        await controller.runJavaScript(
          'window.dispatchEvent(new CustomEvent("secp-lab-voice-result", {detail: ${jsonEncode({'id': id, 'ok': spoken})}}));',
        );
      }
    } catch (_) {
      /* Malformed bridge requests never reach the native reader. */
    }
  }

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
  }

  @override
  void dispose() {
    voice.invokeMethod<void>('stop').catchError((_) {});
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state != AppLifecycleState.resumed) {
      voice.invokeMethod<void>('stop').catchError((_) {});
      // Explicitly stop capture when Android backgrounds the application.
      web?.runJavaScript(
        'document.querySelectorAll("video").forEach(v => { const s = v.srcObject; if (s) s.getTracks().forEach(t => t.stop()); v.srcObject = null; });',
      );
    }
  }

  Future<void> open() async {
    setState(() {
      opening = true;
      error = null;
    });
    try {
      if (!base.hasAuthority ||
          base.scheme != 'https' ||
          base.userInfo.isNotEmpty ||
          base.path.isNotEmpty) {
        throw StateError('Endereço HTTPS de teste não configurado.');
      }
      if (!await Permission.camera.request().isGranted) {
        throw StateError(
          'Autorize a câmera nas configurações do Android para testar.',
        );
      }
      final controller = WebViewController(
        onPermissionRequest: (request) async {
          final current = await web?.currentUrl();
          if (current != null &&
              isLabNavigationAllowed(current, base) &&
              Uri.parse(current).path == '/face-mobile/teste-presenca' &&
              request.types.length == 1 &&
              request.types.contains(WebViewPermissionResourceType.camera) &&
              await Permission.camera.isGranted) {
            await request.grant();
          } else {
            await request.deny();
          }
        },
      );
      await controller.setJavaScriptMode(JavaScriptMode.unrestricted);
      await controller.addJavaScriptChannel(
        'SecpLabVoice',
        onMessageReceived: (message) {
          voiceMessage(message);
        },
      );
      await controller.setNavigationDelegate(
        NavigationDelegate(
          onUrlChange: (change) {
            final value = change.url;
            if (value == null ||
                Uri.tryParse(value)?.path != '/face-mobile/teste-presenca') {
              voice.invokeMethod<void>('stop').catchError((_) {});
            }
            if (value != null &&
                isLabNavigationAllowed(value, base) &&
                const ['/', '/dashboard'].contains(Uri.parse(value).path)) {
              controller.loadRequest(
                base.resolve('/face-mobile/teste-presenca'),
              );
            }
          },
          onNavigationRequest: (request) =>
              isLabNavigationAllowed(request.url, base)
              ? NavigationDecision.navigate
              : NavigationDecision.prevent,
          onSslAuthError: (request) async {
            await request.cancel();
            if (mounted) {
              setState(
                () => error = 'Certificado de desenvolvimento inválido ou expirado. Solicite uma nova versão de teste.',
              );
            }
          },
          onWebResourceError: (failure) {
            if (failure.isForMainFrame == true && mounted) {
              setState(
                () => error =
                    'Não foi possível acessar o laboratório. Conecte o celular à rede interna/VPN que alcança ${base.host}.',
              );
            }
          },
        ),
      );
      if (controller.platform is AndroidWebViewController) {
        final android = controller.platform as AndroidWebViewController;
        await android.setMixedContentMode(MixedContentMode.neverAllow);
        await android.setMediaPlaybackRequiresUserGesture(false);
      }
      if (!mounted) return;
      setState(() => web = controller);
      await controller.loadRequest(base.resolve('/face-mobile/teste-presenca'));
    } catch (e) {
      if (mounted) setState(() => error = e.toString());
    } finally {
      if (mounted) setState(() => opening = false);
    }
  }

  Future<void> leave() async {
    await voice.invokeMethod<void>('stop').catchError((_) {});
    await web?.loadHtmlString(
      '<html><body>Laboratório encerrado.</body></html>',
    );
    await WebViewCookieManager().clearCookies();
    await web?.clearLocalStorage();
    await web?.clearCache();
    if (mounted) {
      setState(() {
        web = null;
        error = null;
      });
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(
      title: const Text('SECP Laboratório'),
      actions: [
        if (web != null)
          IconButton(
            onPressed: () =>
                web!.loadRequest(base.resolve('/face-mobile/teste-presenca')),
            tooltip: 'Ir para teste de presença',
            icon: const Icon(Icons.face),
          ),
        if (web != null)
          IconButton(
            onPressed: leave,
            tooltip: 'Encerrar teste e sair',
            icon: const Icon(Icons.logout),
          ),
      ],
    ),
    body: SafeArea(
      child: Column(
        children: [
          Container(
            width: double.infinity,
            color: Colors.amber.shade100,
            padding: const EdgeInsets.all(10),
            child: const Text(
              'EDIÇÃO DE TESTE • Sem marcação oficial de ponto',
              textAlign: TextAlign.center,
            ),
          ),
          if (error != null)
            Padding(
              padding: const EdgeInsets.all(16),
              child: Text(error!, style: const TextStyle(color: Colors.red)),
            ),
          if (web != null)
            Expanded(child: WebViewWidget(controller: web!))
          else
            Expanded(
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    const Icon(Icons.face, size: 64),
                    const SizedBox(height: 16),
                    const Text(
                      'Teste de presença no Samsung S24+',
                      style: TextStyle(fontSize: 22),
                      textAlign: TextAlign.center,
                    ),
                    const SizedBox(height: 16),
                    Text(
                      'Acesse o laboratório em ${base.host}. Entre com sua matrícula no ambiente de desenvolvimento. Ative o volume de mídia e siga as setas e instruções por voz. O teste não cadastra biometria nem registra ponto.',
                      textAlign: TextAlign.center,
                    ),
                    const SizedBox(height: 24),
                    FilledButton(
                      onPressed: opening ? null : open,
                      child: Text(
                        opening
                            ? 'Abrindo…'
                            : 'Abrir laboratório e permitir câmera',
                      ),
                    ),
                  ],
                ),
              ),
            ),
        ],
      ),
    ),
  );
}
