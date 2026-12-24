"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTransition } from "react";
import {
  ArrowRight,
  Lightbulb,
  RefreshCw,
  Plus,
  Pencil,
  CalendarRange,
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
  ];
  const visiveis = tabs.filter((t) => t.ok).length;
  const proximo = !p.portarias
    ? [
        "1",
        "Cadastre a portaria original",
        "Registre o ato de convocação antes de escolher os servidores.",
        "Ver convocações",
        "/convocacoes#portaria",
      ]
    : !p.servidores
      ? [
          "1",
          "Convoque os servidores",
          "Indique as datas, a modalidade e a chefia de cada período.",
          "Convocar servidor",
          "/convocacoes?lote=1#nova-convocacao",
        ]
      : p.conferencia
        ? [
            "2",
            "Confira o espelho dos convocados",
            "O fechamento está bloqueado até a liberação do recesso.",
            "Inspecionar espelho",
            "/espelho",
          ]
        : p.concluido
          ? [
              "4",
              "Competências autorizadas pela SECAD",
              "Confira os valores e as folgas antes de exportar o relatório.",
              "Abrir fechamento",
              "/folha",
            ]
          : p.pendentes
            ? [
                "3",
                "Há períodos em análise",
                "Cada período autorizado já fica disponível para a SEPAG.",
                "Ver períodos enviados",
                "/homologacao",
              ]
            : [
                "2",
                "Acompanhe o fechamento dos períodos",
                "Dezembro e janeiro são enviados separadamente.",
                "Ver acompanhamento",
                "/acompanhamento",
              ];
  const btn =
    "inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-semibold hover:bg-[var(--muted)]";
  return (
    <div className="space-y-3">
      <header className="space-y-4 rounded-2xl border bg-[var(--card)] p-5 shadow-sm">
        <div className="flex flex-wrap items-center gap-2 text-[11px] font-extrabold uppercase tracking-wide text-[#002f6c] dark:text-blue-200">
          <Link
            href="/cadastros/recessos-forenses"
            className="inline-flex items-center gap-2 hover:underline"
          >
            <CalendarRange size={16} /> Recessos forenses · {rec.sigla}
          </Link>
          <span className="rounded-full bg-blue-50 px-3 py-1 text-blue-900">
            Recesso {rec.ano}/{rec.ano + 1} · 20/12 a 06/01
          </span>
          <span className="rounded-full bg-emerald-50 px-3 py-1 text-emerald-800">
            {p.status.replaceAll("_", " ")}
          </span>
        </div>
        <div>
          <h1 className="text-xl font-black tracking-tight text-[#002f6c] sm:text-2xl dark:text-blue-200">
            Recesso Forense — Gestão Completa & Consolidação para Folha
          </h1>
          <p className="mt-1 text-sm text-[var(--muted-foreground)]">
            Dezembro (20/12 a 31/12) e janeiro (01/01 a 06/01) têm fechamento,
            homologação e autorização independentes.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="w-full sm:w-64">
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
          <button
            className={btn}
            disabled={busy}
            onClick={() => start(() => router.refresh())}
          >
            <RefreshCw className={busy ? "animate-spin" : ""} size={14} />
            Atualizar
          </button>
          {p.acompanhar && (
            <Link
              className={btn + " sm:ml-auto"}
              {...antecipar(base + "/acompanhamento")}
              href={base + "/acompanhamento"}
            >
              <ClipboardCheck size={14} /> Acompanhamento
            </Link>
          )}
        </div>
      </header>
      {visiveis > 0 && (
        <div className="@container">
          <nav
            aria-label="Etapas do recesso"
            className={
              "grid gap-3 " +
              (visiveis === 4
                ? "@min-[34rem]:grid-cols-2 @min-[61rem]:grid-cols-4"
                : visiveis === 3
                  ? "@min-[46rem]:grid-cols-3"
                  : visiveis === 2
                    ? "@min-[34rem]:grid-cols-2"
                    : "")
            }
          >
            {tabs.map((t, i) => {
              if (!t.ok) return null;
              const ativa = path === base + "/" + t.url;
              return (
                <Link
                  {...antecipar(base + "/" + t.url)}
                  key={t.url}
                  aria-current={ativa ? "page" : undefined}
                  href={base + "/" + t.url}
                  className={
                    "group flex min-w-0 flex-col gap-2 rounded-2xl border p-4 shadow-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 " +
                    (ativa
                      ? "border-[#002f6c] bg-[#002f6c] text-white"
                      : "border-[var(--border)] bg-[var(--card)] hover:border-blue-600 hover:shadow-md")
                  }
                >
                  <span className="flex items-center gap-2">
                    <span
                      className={
                        "grid size-7 shrink-0 place-items-center rounded-full text-sm font-black " +
                        (ativa
                          ? "bg-white text-[#002f6c]"
                          : "bg-blue-50 text-[#002f6c]")
                      }
                    >
                      {i + 1}
                    </span>
                    <span
                      className={
                        "text-[11px] font-bold uppercase tracking-wide " +
                        (ativa
                          ? "text-blue-100"
                          : "text-[var(--muted-foreground)]")
                      }
                    >
                      {t.papel}
                    </span>
                    <t.icon
                      className="ml-auto shrink-0"
                      size={18}
                      aria-hidden
                    />
                  </span>
                  <strong className="text-base leading-snug">{t.title}</strong>
                  <span
                    className={
                      "mb-1 text-sm leading-5 " +
                      (ativa
                        ? "text-blue-100"
                        : "text-[var(--muted-foreground)]")
                    }
                  >
                    {t.hint}
                  </span>
                  <span
                    className={
                      "mt-auto flex items-center justify-between gap-1 border-t pt-2 text-xs font-semibold " +
                      (ativa
                        ? "border-white/30"
                        : "text-[#002f6c] dark:text-blue-200")
                    }
                  >
                    {t.resumo}
                    <ChevronRight size={16} aria-hidden className="shrink-0" />
                  </span>
                </Link>
              );
            })}
          </nav>
        </div>
      )}
      {p.gestor && p.status !== "CANCELADO" && (
        <aside
          className={
            "flex flex-wrap items-center gap-3 rounded-2xl border p-4 " +
            (p.concluido
              ? "border-emerald-300 bg-emerald-50 text-emerald-950"
              : p.conferencia
                ? "border-amber-300 bg-amber-50 text-amber-950"
                : "border-blue-200 bg-blue-50 text-blue-950")
          }
        >
          <Lightbulb className="size-6" />
          <div className="flex-1">
            <p className="text-[10px] font-extrabold uppercase tracking-wider">
              Etapa {proximo[0]} de 4
            </p>
            <strong className="text-sm">{proximo[1]}</strong>
            <p className="text-xs">{proximo[2]}</p>
          </div>
          <Link
            {...antecipar(base + proximo[4])}
            className="inline-flex items-center gap-2 rounded-xl bg-[#002f6c] px-4 py-2 text-xs font-bold text-white"
            href={base + proximo[4]}
          >
            {proximo[3]}
            <ArrowRight size={14} />
          </Link>
        </aside>
      )}
    </div>
  );
}
