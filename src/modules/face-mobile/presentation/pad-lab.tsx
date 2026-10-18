"use client";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ScanFace, Volume2 } from "lucide-react";
import { speakLabInstruction, stopLabVoice, type LabVoiceCommand } from "./pad-lab-voice";

type Result = { challengeId?: string; instruction?: "FRONT" | "LEFT" | "RIGHT"; step?: number;
  state: "COLLECTING" | "TEST_ACCEPTED" | "TEST_REJECTED" | "INCONCLUSIVE"; reason?: string };
const instructions = { FRONT: "Olhe de frente para a câmera", LEFT: "Vire levemente o rosto para a sua esquerda ← e mantenha a posição", RIGHT: "Vire levemente o rosto para a sua direita → e mantenha a posição" };
const reasons: Record<string, string> = {
  QUALITY_OR_FACE_COUNT: "Fique sozinho na imagem, aproxime o rosto e melhore a iluminação.",
  FACE_FRONT_REQUIRED: "Comece olhando de frente para a câmera.",
  FOLLOW_DIRECTION: "Faça o movimento indicado e mantenha a posição até a próxima instrução.",
  PASSIVE_UNCERTAIN: "A análise da imagem ficou inconclusiva. Evite contraluz e reflexos.",
  PASSIVE_ATTACK_SIGNAL: "O detector encontrou sinais de apresentação artificial.", FACE_CHANGED: "Não foi possível manter a continuidade do mesmo rosto.",
};

export function PADLab({ enabled }: { enabled: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const controller = useRef<AbortController | null>(null);
  const running = useRef(false);
  const mounted = useRef(true);
  const voiceController = useRef<AbortController | null>(null);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [voiceMessage, setVoiceMessage] = useState("");
  const [voiceTesting, setVoiceTesting] = useState(false);
  const [direction, setDirection] = useState<"FRONT" | "LEFT" | "RIGHT">("FRONT");
  const [informed, setInformed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("Teste experimental: nenhuma marcação ou ativação biométrica será realizada.");
  const [progress, setProgress] = useState(0);
  function closeCamera() {
    running.current = false;
    controller.current?.abort();
    voiceController.current?.abort();
    stopLabVoice();
    stream.current?.getTracks().forEach(t => t.stop());
    stream.current = null;
  }
  useEffect(() => {
    mounted.current = true;
    const hidden = () => { if (document.hidden) { closeCamera(); setBusy(false); setMessage("Teste interrompido. Inicie novamente quando estiver pronto."); } };
    document.addEventListener("visibilitychange", hidden);
    return () => { mounted.current = false; closeCamera(); document.removeEventListener("visibilitychange", hidden); };
  }, []);
  async function announce(command: LabVoiceCommand, signal: AbortSignal) {
    if (!voiceEnabled) return;
    const ok = await speakLabInstruction(command, signal);
    if (mounted.current && !signal.aborted) setVoiceMessage(ok ? "Instruções por voz ativadas. Ajuste o volume de mídia do aparelho." : "Não foi possível reproduzir a voz. Confira o volume e a voz em português do aparelho; as setas continuam disponíveis.");
  }
  async function testVoice() {
    voiceController.current?.abort();
    const abort = new AbortController(); voiceController.current = abort;
    setVoiceTesting(true);
    await announce("FRONT", abort.signal);
    if (mounted.current) setVoiceTesting(false);
  }
  async function start() {
    if (running.current) return;
    running.current = true;
    setBusy(true); setProgress(0);
    const abort = new AbortController(); controller.current = abort;
    try {
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia)
        throw new Error("Use localhost neste PC ou um endereço HTTPS confiável no celular para acessar a câmera.");
      setMessage("Permita o uso da câmera e olhe de frente. Mantenha o rosto bem iluminado.");
      await announce("READY", abort.signal);
      if (!running.current || abort.signal.aborted) throw new Error("Teste interrompido.");
      const media = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } }, audio: false });
      if (!running.current || abort.signal.aborted) { media.getTracks().forEach(t => t.stop()); throw new Error("Teste interrompido."); }
      stream.current = media;
      const preview = video.current;
      if (!preview) throw new Error("Câmera indisponível.");
      preview.srcObject = media;
      await preview.play();
      const call = async (body: unknown): Promise<Result> => {
        const response = await fetch("/api/face-mobile/pad-lab", { method: "POST", cache: "no-store", signal: abort.signal,
          headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error === "LAB_DISABLED" ? "Laboratório ainda não habilitado neste ambiente." : "O teste não pôde ser concluído. Verifique se o motor experimental está disponível e tente novamente.");
        return data;
      };
      let result = await call({ operation: "start" });
      const challengeId = result.challengeId;
      const canvas = document.createElement("canvas");
      try {
        for (let step = 0; step < 6 && result.state === "COLLECTING"; step++) {
          if (!running.current || !mounted.current) throw new Error("Teste interrompido.");
          const instruction = result.instruction ?? "FRONT";
          setDirection(instruction);
          setMessage(step >= 4 ? "Volte a olhar de frente para a câmera" : instructions[instruction]);
          if (step % 2 === 0) await announce(step >= 4 ? "RETURN" : instruction, abort.signal);
          // Give time to read/move on each phase change; hold still for its second frame.
          await new Promise(resolve => setTimeout(resolve, step % 2 === 0 ? 2200 : 950));
          if (!running.current || abort.signal.aborted || document.hidden) throw new Error("Teste interrompido.");
          const scale = Math.min(1, 960 / preview.videoWidth);
          canvas.width = Math.round(preview.videoWidth * scale); canvas.height = Math.round(preview.videoHeight * scale);
          if (!canvas.width || !canvas.height) throw new Error("A câmera ainda não está pronta. Tente novamente.");
          canvas.getContext("2d")!.drawImage(preview, 0, 0, canvas.width, canvas.height);
          const image = canvas.toDataURL("image/jpeg", .85).split(",")[1];
          result = await call({ operation: "frame", challengeId, step, image });
          if (mounted.current) setProgress(step + 1);
        }
      } finally { canvas.width = 0; canvas.height = 0; }
      if (mounted.current) setMessage(result.state === "TEST_ACCEPTED"
        ? "Teste concluído: os sinais experimentais foram atendidos. Este resultado não homologa o PAD e não registra ponto."
        : `Teste ${result.state === "TEST_REJECTED" ? "recusado" : "inconclusivo"}. ${reasons[result.reason ?? ""] ?? "Tente novamente com o rosto bem iluminado."} Nenhum ponto foi registrado.`);
    } catch (e) {
      if (mounted.current && controller.current === abort) setMessage(e instanceof Error && e.name !== "AbortError" ? e.message : "Teste interrompido. Nenhum ponto foi registrado.");
    } finally { if (controller.current === abort) { closeCamera(); if (mounted.current) setBusy(false); } }
  }
  return <section className="max-w-2xl space-y-4 rounded-xl border p-5">
    <p className="text-sm">No PC Windows ou Samsung S24+, olhe de frente, acompanhe a seta e volte à posição inicial. Com as instruções por voz, a coleta leva cerca de 20 a 30 segundos, além do processamento. As seis imagens são analisadas pelo motor privado e não são gravadas neste fluxo.</p>
    <p className="text-sm text-muted-foreground">Este teste combina um detector experimental de apresentação artificial com um desafio aleatório. Fotos, telas, vídeos e câmeras virtuais ainda exigem ensaios de homologação.</p>
    {!enabled && <p role="status" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-950">Laboratório desabilitado neste ambiente. A administração precisa preparar o motor e o acesso de teste.</p>}
    <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={informed} disabled={busy} onChange={e => setInformed(e.target.checked)} />Li as informações e quero iniciar a captura experimental do meu rosto.</label>
    <div className="space-y-2 rounded-lg border bg-muted/40 p-3">
      <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" checked={voiceEnabled} disabled={busy || voiceTesting} onChange={e => { setVoiceEnabled(e.target.checked); if (!e.target.checked) { voiceController.current?.abort(); stopLabVoice(); setVoiceMessage(""); } }} /><Volume2 className="size-4" aria-hidden />Instruções por voz</label>
      <button type="button" disabled={!voiceEnabled || busy || voiceTesting} onClick={() => void testVoice()} className="min-h-10 rounded-md border px-3 py-2 text-sm disabled:opacity-50">{voiceTesting ? "Reproduzindo…" : "Ouvir instrução de teste"}</button>
      <p className="text-xs text-muted-foreground">Ative o volume de mídia. A voz acompanha as setas e não usa o microfone.</p>
      {voiceMessage && <p role="status" className="text-sm">{voiceMessage}</p>}
    </div>
    <p className="text-xs text-muted-foreground">A prévia funciona como um espelho. Siga a sua direita e a sua esquerda; mantenha o celular parado e vire apenas levemente o rosto.</p>
    {/* Mirror only the preview. drawImage(video, ...) above still sends raw frames. */}
    <video ref={video} autoPlay playsInline muted style={{ transform: "scaleX(-1)" }} className="aspect-video w-full rounded-lg bg-slate-950" aria-label="Câmera de teste, prévia espelhada" />
    {busy && <div data-pad-direction={direction} className="flex justify-center rounded-lg bg-blue-50 p-3 text-blue-900 dark:bg-blue-950 dark:text-blue-100" aria-hidden>{direction === "LEFT" ? <ArrowLeft className="size-14" /> : direction === "RIGHT" ? <ArrowRight className="size-14" /> : <ScanFace className="size-14" />}</div>}
    <p role="status" aria-live="polite" className="min-h-12 text-lg font-medium">{message}</p>
    <progress className="w-full" max={6} value={progress} aria-label="Capturas realizadas" />
    <div className="flex flex-wrap gap-3"><button disabled={!enabled || !informed || busy || voiceTesting} onClick={() => void start()} className="rounded-md bg-blue-900 px-4 py-2 text-sm text-white disabled:opacity-50">{busy ? "Teste em andamento…" : "Iniciar teste de presença"}</button>
      {busy && <button onClick={closeCamera} className="rounded-md border px-4 py-2 text-sm">Cancelar e fechar câmera</button>}</div>
  </section>;
}
