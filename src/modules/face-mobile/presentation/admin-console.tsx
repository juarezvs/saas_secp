"use client";
import { useState } from "react";
import { SearchableNativeSelect as Select } from "@/components/ui/searchable-native-select";
import { GeofenceEditor } from "./geofence-editor";

type Row = { id: string; [key: string]: unknown };
type Data = { orgaos: Array<{ id: string; nome: string; sigla: string }>; unidades: Array<{ id: string; orgaoId: string; nome: string }>; policies: Row[]; devices: Row[]; fences: Row[]; events: Row[]; templates: Row[]; totems: Row[] };
const inputClass = "w-full rounded-md border bg-[var(--card)] px-3 py-2 text-sm";
export function FaceMobileConsole({ data, permissions }: { data: Data; permissions: string[] }) {
  const [tab, setTab] = useState<keyof Pick<Data, "policies" | "devices" | "fences" | "events" | "templates" | "totems">>("policies");
  const [orgaoId, setOrgaoId] = useState(data.orgaos[0]?.id ?? "");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [geometry, setGeometry] = useState("");
  const [provisionedSecret, setProvisionedSecret] = useState("");
  const names = { policies: "Políticas", devices: "Dispositivos", fences: "Áreas autorizadas", events: "Sincronização e ocorrências", templates: "Biometrias", totems: "Totens e câmeras" };
  async function execute(payload: unknown) {
    setBusy(true); setMessage("");
    try {
      const r = await fetch("/api/face-mobile/admin", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const body = await r.json();
      if (!r.ok) { setMessage(`Operação recusada: ${body.error}`); return; }
      if (body.token) setProvisionedSecret(body.token);
      setMessage("Operação concluída. Atualize a página para consultar os dados.");
    } catch { setMessage("Serviço indisponível. Tente novamente."); }
    finally { setBusy(false); }
  }
  const filtered = data[tab].filter(row => JSON.stringify(row).toLocaleLowerCase().includes(search.toLocaleLowerCase()));
  return <section className="space-y-4">
    <div className="flex flex-wrap gap-2" role="tablist" aria-label="Administração Face e Mobile">{Object.entries(names).map(([key, label]) => <button type="button" role="tab" aria-selected={tab === key} key={key} className={`rounded-md border px-3 py-2 text-sm ${tab === key ? "bg-blue-900 text-white" : ""}`} onClick={() => { setTab(key as typeof tab); setPage(0); setSearch(""); }}>{label}</button>)}</div>
    <p aria-live="polite" className="text-sm">{message}</p>
    {provisionedSecret && <div className="space-y-2 rounded-lg border border-amber-300 p-3 text-sm"><p>Segredo de provisionamento: guarde na configuração protegida do agente. Será exibido apenas nesta sessão.</p><input type="password" readOnly value={provisionedSecret} className={inputClass} aria-label="Segredo de provisionamento" /><button type="button" onClick={() => navigator.clipboard.writeText(provisionedSecret)}>Copiar segredo</button><button type="button" className="ml-4" onClick={() => setProvisionedSecret("")}>Descartar da tela</button></div>}
    <label className="block text-sm">Pesquisar<input className={inputClass} value={search} onChange={e => { setSearch(e.target.value); setPage(0); }} /></label>
    <div className="overflow-x-auto rounded-xl border"><table className="w-full text-left text-sm"><thead className="bg-[var(--muted)]"><tr><th className="p-3">Identificação</th><th className="p-3">Situação</th><th className="p-3">Detalhes</th><th className="p-3">Ações</th></tr></thead><tbody>
      {filtered.slice(page * 15, (page + 1) * 15).map(row => <tr key={row.id} className="border-t"><td className="max-w-64 break-all p-3">{String(row.name ?? row.modality ?? row.id)}</td><td className="p-3">{String(row.status ?? row.state ?? (row.enabled ? "Habilitada" : "Desabilitada"))}</td><td className="max-w-80 p-3">{String(row.reason ?? row.modelVersion ?? row.platform ?? `Versão ${row.version ?? "—"}`)}</td><td className="p-3">
        {tab === "devices" && permissions.includes("face-mobile:dispositivos:gerenciar") && <button disabled={busy || row.status === "REVOKED"} onClick={() => { const reason = window.prompt("Justificativa para revogar o dispositivo (mínimo 10 caracteres)"); if (reason) void execute({ operation: "device", id: row.id, action: "REVOKE", reason }); }}>Revogar</button>}
        {tab === "policies" && permissions.includes("face-mobile:politicas:gerenciar") && <button disabled={busy || !!row.revokedAt} onClick={() => { const reason = window.prompt("Justificativa para revogar a política (mínimo 10 caracteres)"); if (reason) void execute({ operation: "revokePolicy", id: row.id, reason }); }}>Revogar</button>}
        {tab === "templates" && permissions.includes("face-mobile:biometrias:gerenciar") && <button disabled={busy || row.status === "REVOKED"} onClick={() => { const reason = window.prompt("Justificativa para revogar a biometria (mínimo 10 caracteres)"); if (reason) void execute({ operation: "template", id: row.id, action: "REVOKE", reason }); }}>Revogar</button>}
        {tab === "totems" && permissions.includes("face-mobile:totens:gerenciar") && <button disabled={busy} onClick={() => { const reason = window.prompt("Justificativa para revogar o totem (mínimo 10 caracteres)"); if (reason) void execute({ operation: "revokeTotem", id: row.id, reason }); }}>Revogar</button>}
      </td></tr>)}
      {!filtered.length && <tr><td colSpan={4} className="p-6 text-center text-[var(--muted-foreground)]">Nenhum registro neste escopo.</td></tr>}
    </tbody></table></div>
    <div className="flex items-center gap-3 text-sm"><button disabled={!page} onClick={() => setPage(page - 1)}>Anterior</button><span>Página {page + 1} · {filtered.length} resultados na consulta (máximo 100)</span><button disabled={(page + 1) * 15 >= filtered.length} onClick={() => setPage(page + 1)}>Próxima</button></div>
    {(tab === "policies" || tab === "fences") && permissions.includes(tab === "policies" ? "face-mobile:politicas:gerenciar" : "face-mobile:areas:gerenciar") && <form className="grid gap-3 rounded-xl border p-4 md:grid-cols-2" onSubmit={e => {
      e.preventDefault(); const f = new FormData(e.currentTarget);
      if (tab === "policies") void execute({ operation: "policy", data: { orgaoId, unidadeId: String(f.get("unidadeId") || "") || null, servidorId: null, modality: f.get("modality"), enabled: false,
        validFrom: new Date(String(f.get("from"))).toISOString(), validUntil: new Date(String(f.get("until"))).toISOString(), authorizationReference: f.get("authorization"), legalBasisReference: f.get("legal"), homologationReference: f.get("homologation"), modelVersion: f.get("model"), padVersion: f.get("pad"), maxAccuracyM: Number(f.get("accuracy")), maxSyncHours: 12, maxDevices: 1 } });
      else { try { void execute({ operation: "geofence", data: { orgaoId, unidadeId: f.get("unidadeId"), name: f.get("name"), enabled: false, validFrom: new Date(String(f.get("from"))).toISOString(), validUntil: new Date(String(f.get("until"))).toISOString(), geometry: JSON.parse(String(f.get("geometry"))) } }); } catch { setMessage("Geometria inválida. Informe um círculo ou polígono JSON."); } }
    }}>
      <h2 className="font-semibold md:col-span-2">{tab === "policies" ? "Preparar política — criada desabilitada" : "Preparar área — criada desabilitada"}</h2>
      <label className="text-sm">Órgão<Select className={inputClass} value={orgaoId} onChange={e => setOrgaoId(e.target.value)}>{data.orgaos.map(o => <option key={o.id} value={o.id}>{o.sigla} — {o.nome}</option>)}</Select></label>
      <label className="text-sm">Unidade<Select key={orgaoId} className={inputClass} name="unidadeId" required={tab === "fences"}><option value="">{tab === "policies" ? "Todo o órgão" : "Selecione"}</option>{data.unidades.filter(u => u.orgaoId === orgaoId).map(u => <option value={u.id} key={u.id}>{u.nome}</option>)}</Select></label>
      <label className="text-sm">Início da vigência<input className={inputClass} type="datetime-local" name="from" required /></label><label className="text-sm">Fim da vigência<input className={inputClass} type="datetime-local" name="until" required /></label>
      {tab === "policies" ? <>
        <label className="text-sm">Modalidade<Select className={inputClass} name="modality">{["WEB_FACE", "FIRST_FACE_BUTTON", "TOTEM", "WEB_ENROLLMENT", "ASSISTED_ENROLLMENT", "MOBILE_ONLINE", "MOBILE_ENROLLMENT", "MOBILE_OFFLINE"].map(m => <option key={m}>{m}</option>)}</Select></label>
        {[["authorization", "Referência do ato autorizador"], ["legal", "Referência da base legal"], ["homologation", "Relatório de homologação"], ["model", "Versão do modelo"], ["pad", "Versão do PAD"]].map(([name, label]) => <label key={name} className="text-sm">{label}<input className={inputClass} name={name} required minLength={5} maxLength={500} /></label>)}
        <label className="text-sm">Precisão máxima (metros)<input className={inputClass} type="number" name="accuracy" min={1} max={200} defaultValue={30} required /></label>
      </> : <><label className="text-sm">Nome da área<input className={inputClass} name="name" required /></label><GeofenceEditor value={geometry} onChange={setGeometry} /><label className="text-sm md:col-span-2">Coordenadas e vértices (edição acessível)<textarea className={inputClass} name="geometry" rows={5} required value={geometry} onChange={e => setGeometry(e.target.value)} placeholder={'{"type":"circle","center":{"latitude":-3.1,"longitude":-60.0},"radiusM":100}'} /></label></>}
      <button className="rounded-md bg-blue-900 px-4 py-2 text-sm text-white disabled:opacity-50" disabled={busy || !orgaoId}>Salvar configuração desabilitada</button>
    </form>}
    {tab === "totems" && permissions.includes("face-mobile:totens:gerenciar") && <form className="grid gap-3 rounded-xl border p-4 md:grid-cols-2" onSubmit={e => {
      e.preventDefault(); const f = new FormData(e.currentTarget);
      void execute({ operation: "totem", orgaoId, unidadeId: f.get("unit"), policyId: f.get("policy"), name: f.get("name"), location: f.get("location"), camera: f.get("camera") });
    }}><h2 className="font-semibold md:col-span-2">Provisionar totem desabilitado</h2>
      <label className="text-sm">Órgão<Select value={orgaoId} className={inputClass} onChange={e => setOrgaoId(e.target.value)}>{data.orgaos.map(o => <option key={o.id} value={o.id}>{o.sigla}</option>)}</Select></label>
      <label className="text-sm">Unidade<Select key={orgaoId} required name="unit" className={inputClass}><option value="">Selecione</option>{data.unidades.filter(u => u.orgaoId === orgaoId).map(u => <option key={u.id} value={u.id}>{u.nome}</option>)}</Select></label>
      <label className="text-sm">Política de Totem<Select required name="policy" className={inputClass}><option value="">Selecione</option>{data.policies.filter(p => p.orgaoId === orgaoId && p.modality === "TOTEM" && !p.revokedAt).map(p => <option key={p.id} value={p.id}>{String(p.modelVersion)} — {p.id.slice(0, 8)}</option>)}</Select></label>
      {[["name", "Nome do equipamento"], ["location", "Localização física"], ["camera", "Câmera / índice configurado no agente"]].map(([name, label]) => <label className="text-sm" key={name}>{label}<input className={inputClass} name={name} required /></label>)}
      <button disabled={busy} className="rounded-md bg-blue-900 px-4 py-2 text-sm text-white">Provisionar sem habilitar</button>
    </form>}
  </section>;
}
