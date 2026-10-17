import Flutter
import UIKit
import Security
import Darwin

@main
@objc class AppDelegate: FlutterAppDelegate, FlutterImplicitEngineDelegate {
  override func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?
  ) -> Bool {
    return super.application(application, didFinishLaunchingWithOptions: launchOptions)
  }

  func didInitializeImplicitFlutterEngine(_ engineBridge: FlutterImplicitEngineBridge) {
    GeneratedPluginRegistrant.register(with: engineBridge.pluginRegistry)
    let registrar = engineBridge.pluginRegistry.registrar(forPlugin: "SecpDeviceSecurity")!
    let channel = FlutterMethodChannel(name: "br.jus.trf1.secp/device", binaryMessenger: registrar.messenger())
    channel.setMethodCallHandler { call, result in
      do {
        switch call.method {
        case "publicKey":
          let key = try self.deviceKey()
          guard let publicKey = SecKeyCopyPublicKey(key), let raw = SecKeyCopyExternalRepresentation(publicKey, nil) as Data? else { throw DeviceError.unavailable }
          // ASN.1 SubjectPublicKeyInfo prefix for uncompressed P-256 point.
          let prefix: [UInt8] = [0x30,0x59,0x30,0x13,0x06,0x07,0x2a,0x86,0x48,0xce,0x3d,0x02,0x01,0x06,0x08,0x2a,0x86,0x48,0xce,0x3d,0x03,0x01,0x07,0x03,0x42,0x00]
          let data = Data(prefix) + raw
          result("-----BEGIN PUBLIC KEY-----\n" + data.base64EncodedString() + "\n-----END PUBLIC KEY-----\n")
        case "sign":
          guard let args = call.arguments as? [String: Any], let payload = args["payload"] as? String, payload.utf8.count <= 10000 else { throw DeviceError.unavailable }
          let key = try self.deviceKey()
          guard let signature = SecKeyCreateSignature(key, .ecdsaSignatureMessageX962SHA256, Data(payload.utf8) as CFData, nil) as Data? else { throw DeviceError.unavailable }
          result(signature.base64EncodedString())
        case "clock":
          var boot = timeval()
          var size = MemoryLayout<timeval>.size
          guard sysctlbyname("kern.boottime", &boot, &size, nil, 0) == 0 else { throw DeviceError.unavailable }
          result(["bootId": "secp-ios-boot-v1-\(boot.tv_sec)", "elapsedMs": Int64(ProcessInfo.processInfo.systemUptime * 1000)])
        default: result(FlutterMethodNotImplemented)
        }
      } catch { result(FlutterError(code: "DEVICE_SECURITY_UNAVAILABLE", message: "Chave protegida ou referência temporal indisponível.", details: nil)) }
    }
  }
  enum DeviceError: Error { case unavailable }
  private func deviceKey() throws -> SecKey {
    let tag = Data("br.jus.trf1.secp.device.p256.v1".utf8)
    let query: [String: Any] = [kSecClass as String: kSecClassKey, kSecAttrApplicationTag as String: tag, kSecAttrKeyType as String: kSecAttrKeyTypeECSECPrimeRandom, kSecReturnRef as String: true]
    var item: CFTypeRef?
    if SecItemCopyMatching(query as CFDictionary, &item) == errSecSuccess {
      let existing = item as! SecKey
      guard let attrs = SecKeyCopyAttributes(existing) as? [String: Any],
            attrs[kSecAttrTokenID as String] as? String == kSecAttrTokenIDSecureEnclave as String else { throw DeviceError.unavailable }
      return existing
    }
    guard let access = SecAccessControlCreateWithFlags(nil, kSecAttrAccessibleWhenUnlockedThisDeviceOnly, .privateKeyUsage, nil) else { throw DeviceError.unavailable }
    let attributes: [String: Any] = [kSecAttrKeyType as String: kSecAttrKeyTypeECSECPrimeRandom, kSecAttrKeySizeInBits as String: 256,
      kSecAttrTokenID as String: kSecAttrTokenIDSecureEnclave, kSecPrivateKeyAttrs as String: [kSecAttrIsPermanent as String: true, kSecAttrApplicationTag as String: tag, kSecAttrAccessControl as String: access]]
    guard let key = SecKeyCreateRandomKey(attributes as CFDictionary, nil) else { throw DeviceError.unavailable }
    return key
  }
}
