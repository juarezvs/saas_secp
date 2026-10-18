package br.jus.trf1.secp.secp_mobile

import android.content.Context
import android.os.Handler
import android.os.Looper
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import io.flutter.plugin.common.MethodChannel
import java.util.UUID

/** Laboratory only: fixed, local instructions; no audio capture or supplied text. */
class LabVoice(private val context: Context) {
    private val main = Handler(Looper.getMainLooper())
    private var engine: TextToSpeech? = null
    private var initialized = false
    private var available = false
    private data class Pending(val id: String, val text: String, val result: MethodChannel.Result)
    private var pending: Pending? = null
    private val phrases = mapOf(
        "READY" to "Permita a câmera e mantenha o rosto bem iluminado.",
        "FRONT" to "Olhe de frente para a câmera.",
        "LEFT" to "Vire levemente o rosto para a esquerda e mantenha a posição.",
        "RIGHT" to "Vire levemente o rosto para a direita e mantenha a posição.",
        "RETURN" to "Volte a olhar de frente para a câmera e mantenha a posição."
    )

    fun speak(command: String?, result: MethodChannel.Result) {
        val text = phrases[command]
        if (text == null) { result.success(false); return }
        stop()
        val request = Pending(UUID.randomUUID().toString(), text, result)
        pending = request
        main.postDelayed({ if (pending?.id == request.id) { engine?.stop(); finish(request.id, false) } }, 4500)
        if (engine == null) {
            engine = TextToSpeech(context) { status -> main.post {
                initialized = true
                val tts = engine
                val voice = if (status == TextToSpeech.SUCCESS) tts?.voices?.filter {
                    it.locale.language == "pt" && !it.isNetworkConnectionRequired
                }?.sortedBy { if (it.locale.country == "BR") 0 else 1 }?.firstOrNull() else null
                available = tts != null && voice != null && tts.setVoice(voice) == TextToSpeech.SUCCESS
                tts?.setSpeechRate(1.05f)
                tts?.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
                    override fun onStart(id: String?) {}
                    override fun onDone(id: String?) { main.post { finish(id, true) } }
                    @Deprecated("Android compatibility callback")
                    override fun onError(id: String?) { main.post { finish(id, false) } }
                    override fun onStop(id: String?, interrupted: Boolean) { main.post { finish(id, false) } }
                })
                playPending()
            } }
        } else if (initialized) playPending()
    }

    private fun playPending() {
        val request = pending ?: return
        if (!available || engine?.speak(request.text, TextToSpeech.QUEUE_FLUSH, null, request.id) != TextToSpeech.SUCCESS) finish(request.id, false)
    }
    private fun finish(id: String?, spoken: Boolean) {
        val request = pending ?: return
        if (request.id != id) return
        pending = null
        request.result.success(spoken)
    }
    fun stop() {
        engine?.stop()
        pending?.let { finish(it.id, false) }
    }
    fun shutdown() { stop(); main.removeCallbacksAndMessages(null); engine?.shutdown(); engine = null }
}
