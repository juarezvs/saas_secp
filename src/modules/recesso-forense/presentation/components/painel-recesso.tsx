"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTransition } from "react";
import {
  ArrowRight,
  ListChecks,
  RefreshCw,
  Plus,
  Pencil,
  CalendarRange,
  CalendarCheck,
  FileText,
  Send,
  ClipboardCheck,
  Wallet,
  ChevronRight,
} from "lucide-react";
import { SearchableSelect } from "@/components/ui";
type Props = {
  id: string;
  anos: {
    id: string;
    ano: number;
    sigla: string;
    acesso: {
      convocar: boolean;
      espelho: boolean;
      homologar: boolean;
      folha: boolean;
      acompanhar: boolean;
    };
  }[];
  gestor: boolean;
  convocar: boolean;
  espelho: boolean;
  homologar: boolean;
  folha: boolean;
  acompanhar: boolean;
  portarias: number;
  servidores: number;
  pendentes: number;
  autorizados?: number;
  aguardandoSecad?: number;
  concluido: boolean;
  conferencia: boolean;
  status: string;
};
export function PainelRecesso(p: Props) {
  const router = useRouter(),
    path = usePathname();
  const [busy, start] = useTransition();
  const rec = p.anos.find((a) => a.id === p.id)!;
  const base = "/recesso-forense/" + p.id;
  function antecipar(destino: string) {
    const carregar = () => {
      if (path !== destino) router.prefetch?.(destino);
    };
    return {
      onMouseEnter: carregar,
      onFocus: carregar,
      onTouchStart: carregar,
    };
  }
  const tabs = [
    {
      ok: p.convocar,
      url: "convocacoes",
      icon: FileText,
      title: "Portarias e convocações",
      papel: "Gestão",
      hint: "Cadastre a portaria, as datas e as chefias.",
      resumo: p.portarias + " portaria(s) · " + p.servidores + " convocado(s)",
    },
    {
      ok: p.espelho,
      url: "espelho",
      icon: Send,
      title: "Espelho e envio",
      papel: "Servidor",
      hint: "Confira o ponto e envie um período por vez.",
      resumo: "20 a 31/12  ·  01 a 06/01",
    },
    {
      ok: p.homologar,
      url: "homologacao",
      icon: ClipboardCheck,
      title: "Homologação e autorização",
      papel: "Chefia e SECAD",
      hint: "A chefia homologa. A SECAD autoriza.",
      resumo: p.gestor
        ? p.pendentes -
          (p.aguardandoSecad ?? 0) +
          " na chefia · " +
          (p.aguardandoSecad ?? 0) +
          " na SECAD"
        : "Análise por período",
    },
    {
      ok: p.folha,
      url: "folha",
      icon: Wallet,
      title: "Folha e folgas",
      papel: "SEPAG e SECAP",
      hint: "Consulte e exporte os períodos autorizados.",
      resumo: p.conferencia
        ? "Em conferência"
        : p.gestor
          ? (p.autorizados ?? 0) + " período(s) autorizado(s)"
          : "Autorizados pela SECAD",
    },
    {
      ok: p.espelho || p.folha || p.homologar || p.gestor,
      url: "folgas",
      icon: CalendarCheck,
      title: "Conferência de folgas",
      papel: "Servidor, chefia e SECAP",
      hint: "Veja a conversão e o usufruto do saldo de horas.",
      resumo: "Excedente mensal · 44h",
    },
  ];
  const ativa = tabs.find((t) => t.ok && path === base + "/" + t.url);
  const acompanhamento = path === base + "/acompanhamento";
  const proximo = !p.portarias
    ? {
        titulo: "Cadastre a portaria original",
        ajuda: "Registre o ato de convocação antes de escolher os servidores.",
        acao: "Ver convocações",
        rota: "/convocacoes#portaria",
      }
    : !p.servidores
      ? {
          titulo: "Convoque os servidores",
          ajuda: "Indique as datas, a modalidade e a chefia de cada período.",
          acao: "Convocar servidor",
          rota: "/convocacoes?lote=1#nova-convocacao",
        }
      : p.conferencia
        ? {
            titulo: "Confira o espelho dos convocados",
            ajuda: "O fechamento está bloqueado até a liberação do recesso.",
            acao: "Inspecionar espelho",
            rota: "/espelho",
          }
        : p.concluido
          ? {
              titulo: "Competências autorizadas pela SECAD",
              ajuda:
                "Confira os valores e as folgas antes de exportar o relatório.",
              acao: "Abrir fechamento",
              rota: "/folha",
            }
          : p.pendentes
            ? {
                titulo: "Há períodos em análise",
                ajuda:
                  "Cada período autorizado já fica disponível para a SEPAG.",
                acao: "Ver períodos enviados",
                rota: "/homologacao",
              }
            : {
                titulo: "Acompanhe o fechamento dos períodos",
                ajuda: "Dezembro e janeiro são enviados separadamente.",
                acao: "Ver acompanhamento",
                rota: "/acompanhamento",
              };
  const btn =
    "inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border bg-[var(--card)] px-3 text-xs font-semibold hover:bg-[var(--muted)] disabled:opacity-50";
  return (
    <header className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--muted-foreground)]">
            <Link className="hover:underline" href="/recesso-forense?grade=1">
              Recessos forenses
            </Link>
            <ChevronRight size={13} aria-hidden />
            {rec.sigla} · {rec.ano}/{rec.ano + 1}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-[#002f6c] dark:text-blue-200">
              <CalendarRange size={23} aria-hidden /> Recesso forense
            </h1>
            <span
              className={
                "rounded-full border px-2.5 py-1 text-[11px] font-bold " +
                (p.status === "CANCELADO"
                  ? "border-rose-200 bg-rose-50 text-rose-900"
                  : p.conferencia
                    ? "border-amber-200 bg-amber-50 text-amber-900"
                    : "border-blue-200 bg-blue-50 text-[#002f6c]")
              }
            >
              {p.status.replaceAll("_", " ")}
              {p.conferencia && p.status !== "CANCELADO" && " · Em conferência"}
            </span>
          </div>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <div className="w-full sm:w-56">
            <label
              htmlFor="ano-recesso"
              className="mb-1 block text-xs font-semibold"
            >
              Período e órgão
            </label>
            <SearchableSelect
              id="ano-recesso"
              name="ano-recesso"
              value={p.id}
              options={p.anos.map((a) => ({
                value: a.id,
                label: a.ano + "/" + (a.ano + 1) + " · " + a.sigla,
              }))}
              searchPlaceholder="Filtrar ano ou órgão"
              onValueChange={(id) => {
                if (!id || id === p.id) return;
                const a = p.anos.find((a) => a.id === id);
                if (!a) return;
                const permissoes = a.acesso;
                const rotas = [
                  permissoes.convocar && "convocacoes",
                  permissoes.espelho && "espelho",
                  permissoes.homologar && "homologacao",
                  permissoes.folha && "folha",
                  permissoes.acompanhar && "acompanhamento",
                  (permissoes.espelho ||
                    permissoes.folha ||
                    permissoes.homologar) &&
                    "folgas",
                ].filter(Boolean);
                const destino =
                  rotas.find((rota) => rota && path === base + "/" + rota) ||
                  rotas[0];
                if (destino)
                  router.push("/recesso-forense/" + id + "/" + destino);
              }}
            />
          </div>
          {p.gestor && (
            <>
              <Link
                className={btn}
                href={"/recesso-forense/novo?editar=" + p.id}
              >
                <Pencil size={14} />
                Editar
              </Link>
              <Link className={btn} href={base}>
                <FileText size={14} /> Dados e liberação
              </Link>
              <Link
                href="/recesso-forense/novo"
                className="inline-flex h-9 items-center gap-1 rounded-xl bg-[#007a33] px-3 text-xs font-bold text-white"
              >
                <Plus size={15} />
                Novo recesso
              </Link>
            </>
          )}
          {!acompanhamento && path !== base + "/homologacao" && (
            <button
              type="button"
              className={btn}
              disabled={busy}
              onClick={() => start(() => router.refresh())}
            >
              <RefreshCw className={busy ? "animate-spin" : ""} size={14} />
              {busy ? "Atualizando…" : "Atualizar"}
            </button>
          )}
        </div>
      </div>
      <div className="overflow-hidden rounded-2xl border bg-[var(--card)] shadow-sm">
        <div className="flex flex-wrap items-stretch gap-1 p-1.5">
          <nav
            aria-label="Etapas do recesso"
            className="grid w-full flex-auto grid-cols-2 gap-1 sm:flex sm:w-auto sm:flex-wrap"
          >
            {tabs.map(
              (t, i) =>
                t.ok && (
                  <Link
                    key={t.url}
                    href={base + "/" + t.url}
                    prefetch={false}
                    {...antecipar(base + "/" + t.url)}
                    aria-current={ativa === t ? "page" : undefined}
                    title={t.papel + " · " + t.hint}
                    className={
                      "flex min-h-11 flex-auto items-center gap-1.5 rounded-xl px-2 sm:px-3 py-2 text-xs font-bold focus-visible:outline-2 focus-visible:outline-blue-500 " +
                      (ativa === t
                        ? "bg-[#002f6c] text-white"
                        : "text-[#002f6c] hover:bg-[var(--muted)] dark:text-blue-200")
                    }
                  >
                    <t.icon size={16} className="shrink-0" aria-hidden />
                    <span className="min-w-0 [overflow-wrap:anywhere]">
                      {t.title}
                      <span className="sr-only">
                        {" "}
                        · {t.papel} · {t.hint}
                      </span>
                    </span>
                    {i === 2 && p.gestor && p.pendentes > 0 && (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-amber-950">
                        {p.pendentes}
                        <span className="sr-only"> pendentes</span>
                      </span>
                    )}
                  </Link>
                ),
            )}
          </nav>
          {p.acompanhar && (
            <Link
              href={base + "/acompanhamento"}
              prefetch={false}
              {...antecipar(base + "/acompanhamento")}
              aria-current={acompanhamento ? "page" : undefined}
              className={
                "inline-flex min-h-11 flex-auto items-center justify-center gap-2 rounded-xl px-3 text-xs font-bold " +
                (acompanhamento
                  ? "bg-[#002f6c] text-white"
                  : "bg-[var(--muted)] hover:underline")
              }
            >
              <ListChecks size={16} /> Acompanhamento
            </Link>
          )}
        </div>
        {p.gestor &&
          p.status !== "CANCELADO" &&
          (ativa || path !== base + proximo.rota) && (
            <aside className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t bg-[var(--muted)]/50 px-4 py-2 text-xs">
              {ativa && (
                <span className="text-[var(--muted-foreground)]">
                  {ativa.resumo}
                </span>
              )}
              {path !== base + proximo.rota && (
                <>
                  <strong className="sm:ml-auto" title={proximo.ajuda}>
                    {proximo.titulo}
                  </strong>
                  <Link
                    {...antecipar(base + proximo.rota)}
                    href={base + proximo.rota}
                    className="inline-flex min-h-8 items-center gap-1 font-bold text-[#002f6c] hover:underline dark:text-blue-200"
                  >
                    {proximo.acao} <ArrowRight size={14} />
                  </Link>
                </>
              )}
            </aside>
          )}
      </div>
    </header>
  );
}
