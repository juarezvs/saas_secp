import 'dart:convert';

import 'package:camera/camera.dart';
import 'package:flutter/material.dart';
import 'package:geolocator/geolocator.dart';
import 'package:uuid/uuid.dart';

import 'api.dart';
import 'security.dart';
import 'sync.dart';
import 'capture_file.dart';

class CaptureScreen extends StatefulWidget {
  final SecpApi api;
  final Map<String, dynamic> bootstrap;
  final bool enrollment;
  const CaptureScreen({
    super.key,
    required this.api,
    required this.bootstrap,
    this.enrollment = false,
  });
  @override
  State<CaptureScreen> createState() => _CaptureScreenState();
}

class _CaptureScreenState extends State<CaptureScreen>
    with WidgetsBindingObserver {
  CameraController? controller;
  String message =
      'Prepare a câmera frontal. A confirmação depende da validação pelo SECP.';
  bool busy = false;
  bool informed = false;
  String? selectedFence;
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    final fences = widget.bootstrap['geofences'] as List? ?? [];
    if (fences.isNotEmpty) selectedFence = fences.first['id'];
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    controller?.dispose();
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.inactive ||
        state == AppLifecycleState.paused) {
      controller?.dispose();
      controller = null;
    }
  }

  Future<void> openCamera() async {
    try {
      final cameras = await availableCameras();
      final front = cameras.where(
        (c) => c.lensDirection == CameraLensDirection.front,
      );
      if (front.isEmpty) throw SecpException('FRONT_CAMERA_REQUIRED');
      final next = CameraController(
        front.first,
        ResolutionPreset.medium,
        enableAudio: false,
        imageFormatGroup: ImageFormatGroup.jpeg,
      );
      await next.initialize();
      if (!mounted) {
        await next.dispose();
        return;
      }
      setState(() => controller = next);
    } catch (e) {
      if (mounted) setState(() => message = 'Câmera indisponível: $e');
    }
  }

  Future<void> submit() async {
    if (controller?.value.isInitialized != true || busy) return;
    setState(() {
      busy = true;
      message = 'Validando sessão, localização e captura…';
    });
    String? capturedPath;
    try {
      final challenge = await widget.api.request(
        'verification/start',
        data: {'purpose': widget.enrollment ? 'ENROLL' : 'MARK'},
      );
      Position? position;
      if (!widget.enrollment) {
        if (!await Geolocator.isLocationServiceEnabled()) {
          throw SecpException('LOCATION_UNAVAILABLE');
        }
        var permission = await Geolocator.checkPermission();
        if (permission == LocationPermission.denied) {
          permission = await Geolocator.requestPermission();
        }
        if (permission == LocationPermission.denied ||
            permission == LocationPermission.deniedForever) {
          throw SecpException('LOCATION_PERMISSION_REQUIRED');
        }
        position = await Geolocator.getCurrentPosition(
          locationSettings: const LocationSettings(
            accuracy: LocationAccuracy.high,
            timeLimit: Duration(seconds: 15),
          ),
        );
        if (position.isMocked) throw SecpException('MOCK_LOCATION_REJECTED');
      }
      final photo = await controller!.takePicture();
      capturedPath = photo.path;
      await rememberCapture(capturedPath);
      final image = base64Encode(await photo.readAsBytes());
      await deleteCapture(capturedPath);
      final verified = await widget.api.request(
        'verification/complete',
        data: {
          'verificationId': challenge['verificationId'],
          'nonce': challenge['nonce'],
          'image': image,
        },
      );
      if (widget.enrollment) {
        setState(
          () => message = verified['state'] == 'PENDING_APPROVAL'
              ? 'Cadastro aguardando aprovação.'
              : 'Verificação inconclusiva. Cadastro não ativado.',
        );
        return;
      }
      if (verified['state'] != 'VERIFIED') {
        throw SecpException('SERVER_BIOMETRIC_PROOF_REQUIRED');
      }
      final storedAnchor = await DeviceSecurity.storage.read(key: 'anchor');
      final deviceId = await DeviceSecurity.storage.read(key: 'deviceId');
      if (storedAnchor == null || deviceId == null) {
        throw SecpException('ONLINE_PREPARATION_REQUIRED');
      }
      final anchor = jsonDecode(storedAnchor);
      final clock = await DeviceSecurity().clock();
      if (clock['bootId'] != anchor['bootId']) {
        throw SecpException('DEVICE_RESTART_REAUTHENTICATION_REQUIRED');
      }
      final delta =
          (clock['elapsedMs'] as num).toInt() -
          (anchor['elapsedMs'] as num).toInt();
      final capturedAt = DateTime.parse(anchor['at'])
          .add(Duration(milliseconds: delta));
      final fences = widget.bootstrap['geofences'] as List;
      if (fences.isEmpty) throw SecpException('NO_AUTHORIZED_AREA');
      // Server independently evaluates geometry and GPS uncertainty. No client-side confirmation.
      final fence = fences.firstWhere(
        (f) => f['id'] == selectedFence,
        orElse: () => throw SecpException('SELECT_AUTHORIZED_AREA'),
      );
      final envelope = <String, dynamic>{
        'version': 1,
        'eventId': const Uuid().v4(),
        'deviceId': deviceId,
        'policyId': widget.bootstrap['policy']['id'],
        'geofenceId': fence['id'],
        'geofenceVersion': fence['version'],
        'capturedAt': capturedAt.toUtc().toIso8601String(),
        'offline': false,
        'location': {
          'latitude': position!.latitude,
          'longitude': position.longitude,
          'accuracyM': position.accuracy,
          'measuredAt': position.timestamp.toUtc().toIso8601String(),
          'mocked': position.isMocked,
        },
        'clock': {
          'anchorId': anchor['id'],
          'bootId': clock['bootId'],
          'elapsedMs': clock['elapsedMs'],
        },
        'verificationId': verified['verificationId'],
      };
      envelope['signature'] = await DeviceSecurity().sign(
        canonicalJson(envelope),
      );
      // Retain the signed online attempt before transmission so a lost acknowledgement can be reconciled.
      await PendingQueue().add(envelope);
      final result = await widget.api.request('events', data: envelope);
      await PendingQueue().sync(widget.api);
      if (!mounted) return;
      setState(
        () => message = result['message'] ?? 'Tentativa aguardando validação.',
      );
    } catch (e) {
      if (mounted) {
        setState(
          () => message =
              'Solicitação não confirmada: $e. Consulte a sincronização.',
        );
      }
    } finally {
      if (capturedPath != null) await deleteCapture(capturedPath);
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(
      title: Text(
        widget.enrollment ? 'Minha biometria' : 'Registrar meu ponto',
      ),
    ),
    body: ListView(
      padding: const EdgeInsets.all(20),
      children: [
        const Text(
          'A captura serve à identificação funcional autorizada. Imagens temporárias são eliminadas. Consulte a política de tratamento e retenção do órgão.',
        ),
        CheckboxListTile(
          value: informed,
          title: const Text('Li as informações sobre tratamento biométrico'),
          onChanged: busy ? null : (v) => setState(() => informed = v ?? false),
        ),
        if (!widget.enrollment)
          DropdownButtonFormField<String>(
            initialValue: selectedFence,
            decoration: const InputDecoration(labelText: 'Área autorizada'),
            items: (widget.bootstrap['geofences'] as List)
                .map<DropdownMenuItem<String>>(
                  (g) =>
                      DropdownMenuItem(value: g['id'], child: Text(g['name'])),
                )
                .toList(),
            onChanged: busy ? null : (v) => setState(() => selectedFence = v),
          ),
        if (controller?.value.isInitialized == true)
          AspectRatio(
            aspectRatio: controller!.value.aspectRatio,
            child: CameraPreview(controller!),
          ),
        FilledButton(
          onPressed: !informed || busy ? null : openCamera,
          child: const Text('Abrir câmera frontal'),
        ),
        FilledButton(
          onPressed:
              !informed || busy || controller?.value.isInitialized != true
              ? null
              : submit,
          child: Text(
            busy
                ? 'Validando…'
                : widget.enrollment
                ? 'Solicitar cadastro'
                : 'Solicitar marcação',
          ),
        ),
        Semantics(liveRegion: true, child: Text(message)),
      ],
    ),
  );
}
