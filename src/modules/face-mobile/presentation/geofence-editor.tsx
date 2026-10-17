"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import type * as Leaflet from "leaflet";
import "leaflet/dist/leaflet.css";
import { geometrySchema, type Geometry } from "../domain/contracts";
import { validateGeometry } from "../domain/geofence";

export function GeofenceEditor({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<Leaflet.Map | null>(null);
  const layer = useRef<Leaflet.LayerGroup | null>(null);
  const leaflet = useRef<typeof Leaflet | null>(null);
  const current = useRef(value), callback = useRef(onChange);
  const [mode, setMode] = useState<"circle" | "polygon">("circle");
  const modeRef = useRef(mode);
  const [radius, setRadius] = useState(100);
  const radiusRef = useRef(radius);
  const [query, setQuery] = useState("");
  const [message, setMessage] = useState("Selecione círculo ou polígono e clique no mapa. A área será salva desabilitada.");
  const [searching, setSearching] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => { current.current = value; callback.current = onChange; modeRef.current = mode; radiusRef.current = radius; }, [value, onChange, mode, radius]);
  const geometryStatus = useMemo(() => {
    if (!value) return "";
    const parsed = geometrySchema.safeParse(safeJson(value));
    if (!parsed.success) return "Complete a geometria: o polígono exige pelo menos três vértices.";
    try { validateGeometry(parsed.data); return "Geometria pronta para validação no servidor. A precisão do GPS também será considerada."; }
    catch (e) { return e instanceof Error ? e.message : "Geometria inválida"; }
  }, [value]);
  useEffect(() => {
    let cancelled = false;
    import("leaflet").then(L => {
      if (cancelled || !container.current) return;
      leaflet.current = L;
      const m = L.map(container.current).setView([-3.1, -60.02], 15);
      map.current = m;
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(m);
      layer.current = L.layerGroup().addTo(m);
      setReady(true);
      m.on("click", (event: Leaflet.LeafletMouseEvent) => {
        const p = { latitude: Number(event.latlng.lat.toFixed(7)), longitude: Number(event.latlng.lng.toFixed(7)) };
        const draft = safeJson(current.current);
        const vertices = draft?.type === "polygon" && Array.isArray(draft.vertices) ? draft.vertices.filter((v: { latitude?: unknown; longitude?: unknown }) => typeof v?.latitude === "number" && typeof v?.longitude === "number" && Number.isFinite(v.latitude) && Number.isFinite(v.longitude)) : [];
        const g: Geometry = modeRef.current === "circle" ? { type: "circle", center: p, radiusM: radiusRef.current } : {
          type: "polygon", vertices: [...vertices, p].slice(0, 200),
        };
        // While drawing, one/two vertices are allowed in the editor; saving validates >=3.
        callback.current(JSON.stringify(g, null, 2));
      });
    });
    return () => { cancelled = true; map.current?.remove(); map.current = null; };
  }, []);
  useEffect(() => {
    const L = leaflet.current, group = layer.current;
    if (!L || !group) return;
    group.clearLayers();
    const parsed = geometrySchema.safeParse(safeJson(value));
    if (!parsed.success) {
      const draft = safeJson(value);
      if (draft?.type === "polygon" && Array.isArray(draft.vertices) && draft.vertices.length < 3) {
        const points = draft.vertices.filter((p: { latitude?: unknown; longitude?: unknown }) => typeof p?.latitude === "number" && typeof p?.longitude === "number").map((p: { latitude: number; longitude: number }) => [p.latitude, p.longitude] as Leaflet.LatLngTuple);
        L.polyline(points).addTo(group);
        points.forEach((p: Leaflet.LatLngTuple) => L.circleMarker(p, { radius: 4 }).addTo(group));
      }
      return;
    }
    const g = parsed.data;
    if (g.type === "circle") L.circle([g.center.latitude, g.center.longitude], { radius: g.radiusM }).addTo(group);
    else L.polygon(g.vertices.map(p => [p.latitude, p.longitude] as Leaflet.LatLngTuple)).addTo(group);
  }, [value, ready]);
  async function searchAddress() {
    if (query.trim().length < 5 || searching) return;
    setSearching(true);
    try {
      const response = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(query)}`, { signal: AbortSignal.timeout(10000) });
      if (!response.ok) throw new Error();
      const rows = await response.json();
      if (!rows.length) { setMessage("Endereço não encontrado. Posicione o mapa ou informe coordenadas."); return; }
      map.current?.setView([Number(rows[0].lat), Number(rows[0].lon)], 17);
      setMessage("Endereço localizado. Desenhe o perímetro autorizado.");
    } catch { setMessage("Pesquisa de endereço indisponível. A edição por coordenadas continua disponível."); }
    finally { setSearching(false); }
  }
  return <div className="space-y-3 md:col-span-2">
    <div className="flex flex-wrap gap-2"><input className="min-w-48 flex-1 rounded-md border px-3 py-2 text-sm" value={query} onChange={e => setQuery(e.target.value)} placeholder="Endereço para localizar no mapa" aria-label="Pesquisar endereço" /><button type="button" disabled={searching} onClick={() => void searchAddress()} className="rounded-md border px-3 text-sm">Localizar</button></div>
    <div className="flex flex-wrap items-center gap-3 text-sm"><button type="button" aria-pressed={mode === "circle"} onClick={() => { setMode("circle"); onChange(""); }}>Círculo</button><button type="button" aria-pressed={mode === "polygon"} onClick={() => { setMode("polygon"); onChange(""); }}>Polígono</button><label>Raio (m)<input className="ml-2 w-24 rounded border p-1" type="number" min={5} max={100000} value={radius} onChange={e => {
      const r = Number(e.target.value); setRadius(r);
      const parsed = geometrySchema.safeParse(safeJson(value));
      if (parsed.success && parsed.data.type === "circle") onChange(JSON.stringify({ ...parsed.data, radiusM: r }, null, 2));
    }} /></label><button type="button" onClick={() => onChange("")}>Limpar desenho</button></div>
    <div ref={container} className="relative z-0 h-80 rounded-lg border" aria-label="Mapa de desenho do perímetro" />
    <p className="text-xs text-[var(--muted-foreground)]" role="status">{geometryStatus || message} Mapas e pesquisa: OpenStreetMap. Cálculos de geofence funcionam sem acesso aos mapas.</p>
  </div>;
}
function safeJson(text: string) { try { return JSON.parse(text); } catch { return null; } }
