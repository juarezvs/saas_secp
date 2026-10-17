"use client";
import { useEffect, useRef, useState } from "react";
import { SearchableSelect } from "@/components/ui/searchable-select";

export function FacialCapture({ assisted = false }: { assisted?: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("A captura depende de autorização institucional e de modelo/PAD homologados.");
  const [camera, setCamera] = useState(false);
  const [informed, setInformed] = useState(false);
  const [verificationId, setVerificationId] = useState<string | null>(null);
  const [servidorId, setServidorId] = useState("");
  const [password, setPassword] = useState("");
  const [presential, setPresential] = useState(false);
  useEffect(() => () => stream.current?.getTracks().forEach(t => t.stop()), []);
  async function capture(purpose: "ENROLL" | "VERIFY") {
    if (!video.current || !camera) return;
    setBusy(true);
    setVerificationId(null);
    try {
      const call = async (payload: unknown) => {
        const response = await fetch(assisted ? "/api/face-mobile/assisted" : "/api/face-mobile/capture", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
        const data = await response.json(); if (!response.ok) throw new Error(data.error); return data;
      };
      const session = await call(assisted ? { operation: "start", servidorId, senha: password, presencial: presential } : { operation: "start", purpose });
      setPassword("");
      const canvas = document.createElement("canvas");
      const scale = Math.min(1, 1280 / video.current.videoWidth);
      canvas.width = Math.round(video.current.videoWidth * scale); canvas.height = Math.round(video.current.videoHeight * scale);
      canvas.getContext("2d")!.drawImage(video.current, 0, 0, canvas.width, canvas.height);
      const image = canvas.toDataURL("image/jpeg", 0.85).split(",")[1];
      const result = await call({ operation: "complete", ...(assisted ? { servidorId } : {}), capture: { verificationId: session.verificationId, nonce: session.nonce, image } });
      if (result.state === "VERIFIED") setVerificationId(result.verificationId);
      setMessage(result.state === "PENDING_APPROVAL" ? "Cadastro recebido para aprovação. A biometria ainda não está ativa." : result.state === "VERIFIED" ? "Identidade verificada pelo servidor. Nenhuma marcação foi solicitada nesta tela de biometria." : "Verificação inconclusiva. Nenhuma marcação foi registrada.");
    } catch (e) { setMessage(`Captura não concluída: ${e instanceof Error ? e.message : "serviço indisponível"}`); }
    finally { setBusy(false); }
  }
  return <section className="max-w-2xl space-y-4 rounded-xl border p-5">
    {assisted && <div className="space-y-3">
      <label className="block text-sm" htmlFor="assisted-employee">Servidor (nome ou matrícula)</label>
      <SearchableSelect id="assisted-employee" name="servidorId" options={[]} value={servidorId} asyncSearchUrl="/api/face-mobile/assisted" onValueChange={setServidorId} placeholder="Pesquisar servidor ativo" />
      <label className="block text-sm">Senha do operador para reautenticação<input className="mt-1 block w-full rounded-md border px-3 py-2" type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} /></label>
      <label className="flex gap-2 text-sm"><input type="checkbox" checked={presential} onChange={e => setPresential(e.target.checked)} />Conferi presencialmente a identidade funcional do servidor selecionado.</label>
    </div>}
    <p className="text-sm">A biometria é um dado sensível. A finalidade desta captura é identificação para frequência nas modalidades autorizadas pelo órgão. O SECP avalia qualidade, presença real e identidade; a ativação depende da política e da aprovação institucional. Consulte a administração sobre base legal, retenção e seus direitos.</p>
    <label className="flex gap-2 text-sm"><input type="checkbox" checked={informed} onChange={e => setInformed(e.target.checked)} />Li as informações sobre o tratamento biométrico.</label>
    <video ref={video} autoPlay muted playsInline className="aspect-video w-full rounded-lg bg-slate-950" aria-label="Pré-visualização da câmera" />
    <div className="flex flex-wrap gap-3"><button className="rounded-md border px-3 py-2 text-sm disabled:opacity-50" disabled={busy || !informed} onClick={async () => {
      if (camera) { stream.current?.getTracks().forEach(t => t.stop()); stream.current = null; setCamera(false); return; }
      try { stream.current = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, facingMode: "user" }, audio: false });
        if (video.current) video.current.srcObject = stream.current; setCamera(true);
      } catch { setMessage("Não foi possível abrir a câmera. Verifique a permissão e o dispositivo."); }
    }}>{camera ? "Fechar câmera" : "Abrir câmera"}</button>
      <button className="rounded-md bg-blue-900 px-3 py-2 text-sm text-white disabled:opacity-50" disabled={busy || !camera || !informed || (assisted && (!servidorId || !password || !presential))} onClick={() => void capture("ENROLL")}>Solicitar cadastro</button>
      {!assisted && <button className="rounded-md border px-3 py-2 text-sm disabled:opacity-50" disabled={busy || !camera || !informed} onClick={() => void capture("VERIFY")}>Verificar identidade</button>}
      {verificationId && <button className="rounded-md bg-emerald-800 px-3 py-2 text-sm text-white disabled:opacity-50" disabled={busy} onClick={async () => {
        setBusy(true);
        try {
          const r = await fetch("/api/face-mobile/mark", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ verificationId }) });
          const result = await r.json();
          setMessage(result.state === "CONFIRMED" ? "Marcação confirmada pelo SECP." : `Marcação não confirmada: ${result.error ?? result.message}`);
          if (result.state === "CONFIRMED") setVerificationId(null);
        } catch { setMessage("Falha de comunicação. Consulte o histórico antes de tentar novamente."); }
        finally { setBusy(false); }
      }}>Confirmar solicitação de ponto</button>}
    </div><p aria-live="polite" className="text-sm">{busy ? "Avaliando captura no servidor…" : message}</p>
  </section>;
}
