package br.jus.trf1.secp.secp_mobile

import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel
import android.os.SystemClock
import android.provider.Settings
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.security.keystore.KeyInfo
import android.util.Base64
import java.security.KeyStore
import java.security.KeyPairGenerator
import java.security.KeyFactory
import java.security.Signature
import java.security.spec.ECGenParameterSpec

class MainActivity : FlutterActivity() {
    private var labVoice: LabVoice? = null
    private val alias = "secp_mobile_device_p256_v1"
    private fun store(): KeyStore = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
    private fun ensureKey(): KeyStore {
        var ks = store()
        if (!ks.containsAlias(alias)) {
            val generator = KeyPairGenerator.getInstance(KeyProperties.KEY_ALGORITHM_EC, "AndroidKeyStore")
            generator.initialize(KeyGenParameterSpec.Builder(alias, KeyProperties.PURPOSE_SIGN or KeyProperties.PURPOSE_VERIFY)
                .setAlgorithmParameterSpec(ECGenParameterSpec("secp256r1"))
                .setDigests(KeyProperties.DIGEST_SHA256).setUserAuthenticationRequired(false).build())
            generator.generateKeyPair()
            ks = store()
        }
        val key = ks.getKey(alias, null) as java.security.PrivateKey
        val info = KeyFactory.getInstance(key.algorithm, "AndroidKeyStore").getKeySpec(key, KeyInfo::class.java)
        @Suppress("DEPRECATION")
        if (!info.isInsideSecureHardware) throw IllegalStateException("HARDWARE_KEYSTORE_REQUIRED")
        return ks
    }
    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        if (applicationContext.packageName.endsWith(".lab")) {
            labVoice = LabVoice(applicationContext)
            MethodChannel(flutterEngine.dartExecutor.binaryMessenger, "br.jus.trf1.secp/lab-voice").setMethodCallHandler { call, result ->
                when (call.method) {
                    "speak" -> labVoice?.speak(call.argument<String>("command"), result) ?: result.success(false)
                    "stop" -> { labVoice?.stop(); result.success(null) }
                    else -> result.notImplemented()
                }
            }
        }
        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, "br.jus.trf1.secp/device").setMethodCallHandler { call, result ->
            try {
                when (call.method) {
                    "publicKey" -> {
                        val publicKey = ensureKey().getCertificate(alias).publicKey.encoded
                        val b64 = Base64.encodeToString(publicKey, Base64.NO_WRAP)
                        result.success("-----BEGIN PUBLIC KEY-----\n" + b64.chunked(64).joinToString("\n") + "\n-----END PUBLIC KEY-----\n")
                    }
                    "sign" -> {
                        val payload = call.argument<String>("payload") ?: throw IllegalArgumentException("PAYLOAD_REQUIRED")
                        if (payload.length > 10000) throw IllegalArgumentException("PAYLOAD_TOO_LARGE")
                        val signature = Signature.getInstance("SHA256withECDSA")
                        signature.initSign(ensureKey().getKey(alias, null) as java.security.PrivateKey)
                        signature.update(payload.toByteArray(Charsets.UTF_8))
                        result.success(Base64.encodeToString(signature.sign(), Base64.NO_WRAP))
                    }
                    "clock" -> {
                        val boot = Settings.Global.getInt(contentResolver, Settings.Global.BOOT_COUNT)
                        result.success(mapOf("bootId" to "secp-android-boot-v1-$boot", "elapsedMs" to SystemClock.elapsedRealtime()))
                    }
                    else -> result.notImplemented()
                }
            } catch (e: Exception) { result.error("DEVICE_SECURITY_UNAVAILABLE", "Chave protegida ou referência temporal indisponível.", null) }
        }
    }
    override fun onPause() { labVoice?.stop(); super.onPause() }
    override fun onDestroy() { labVoice?.shutdown(); labVoice = null; super.onDestroy() }
}
