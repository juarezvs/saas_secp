export const labVoiceCommands = {
  READY: "Permita a câmera e mantenha o rosto bem iluminado.",
  FRONT: "Olhe de frente para a câmera.",
  LEFT: "Vire levemente o rosto para a esquerda e mantenha a posição.",
  RIGHT: "Vire levemente o rosto para a direita e mantenha a posição.",
  RETURN: "Volte a olhar de frente para a câmera e mantenha a posição.",
} as const;
export type LabVoiceCommand = keyof typeof labVoiceCommands;
type VoiceWindow = Window & { SecpLabVoice?: { postMessage: (message: string) => void } };

export function stopLabVoice() {
  if (typeof window === "undefined") return;
  try { (window as VoiceWindow).SecpLabVoice?.postMessage(JSON.stringify({ action: "stop" })); } catch { /* Navigation may already have disposed the channel. */ }
  window.speechSynthesis?.cancel();
}

/** Fixed instructions only. A bounded wait keeps the challenge within its timing window. */
export function speakLabInstruction(command: LabVoiceCommand, signal?: AbortSignal): Promise<boolean> {
  if (signal?.aborted || typeof window === "undefined") return Promise.resolve(false);
  return new Promise(resolve => {
    let finished = false;
    const id = crypto.randomUUID();
    const finish = (ok: boolean) => {
      if (finished) return;
      finished = true;
      clearTimeout(timeout);
      signal?.removeEventListener("abort", abort);
      window.removeEventListener("secp-lab-voice-result", receive);
      resolve(ok);
    };
    const abort = () => { stopLabVoice(); finish(false); };
    const receive = (event: Event) => {
      const detail = (event as CustomEvent<{ id?: string; ok?: boolean }>).detail;
      if (detail?.id === id) finish(detail.ok === true);
    };
    const timeout = setTimeout(() => { stopLabVoice(); finish(false); }, 5000);
    signal?.addEventListener("abort", abort, { once: true });
    try {
      const native = (window as VoiceWindow).SecpLabVoice;
      if (native) {
        window.addEventListener("secp-lab-voice-result", receive);
        native.postMessage(JSON.stringify({ action: "speak", id, command }));
      } else if (window.speechSynthesis && typeof SpeechSynthesisUtterance !== "undefined") {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(labVoiceCommands[command]);
        utterance.lang = "pt-BR";
        utterance.rate = 1.05;
        const voice = window.speechSynthesis.getVoices().find(v => v.lang.replace("_", "-").toLowerCase() === "pt-br" && v.localService);
        if (voice) utterance.voice = voice;
        utterance.onend = () => finish(true);
        utterance.onerror = () => finish(false);
        window.speechSynthesis.speak(utterance);
      } else finish(false);
    } catch { finish(false); }
  });
}
