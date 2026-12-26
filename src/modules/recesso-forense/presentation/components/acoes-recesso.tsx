"use client";

import Link from "next/link";
import {
  CalendarDays,
  ClipboardCheck,
  Copy,
  Eye,
  FileText,
  ListChecks,
  Pencil,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { useDataTableSelection } from "@/components/listagens/data-table-selection";
import { excluirRecessoForenseAction } from "../../application/actions/recesso-forense.actions";
import { ExcluirRecessoForenseButton } from "./excluir-recesso-forense-button";

type Props = {
  recessos: { id: string; ano: number; podeExcluir: boolean }[];
  podeGerenciar: boolean;
  podeGerenciarConvocacoes: boolean;
  podeVerFolha?: boolean;
  podeHomologar?: boolean;
  proprio?: boolean;
  somenteFolha?: boolean;
  visualizacaoServidor: boolean;
};

const estilo =
  "inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition hover:bg-[var(--muted)] disabled:opacity-50";

export function AcoesRecesso({
  recessos,
  podeGerenciar,
  podeGerenciarConvocacoes,
  podeVerFolha,
  podeHomologar,
  proprio,
  somenteFolha,
  visualizacaoServidor,
}: Props) {
  const { selecionados, selecionar } = useDataTableSelection();
  const atual =
    selecionados.size === 1
      ? recessos.find(({ id }) => selecionados.has(id))
      : undefined;
  const base = `/recesso-forense/${atual?.id}`;
  const visualizar = somenteFolha
    ? "/folha"
    : visualizacaoServidor
      ? "/acompanhamento"
      : "";

  function acao(Icone: LucideIcon, texto: string, href: string) {
    const conteudo = (
      <>
        <Icone className="size-4" aria-hidden="true" />
        {texto}
      </>
    );
    return atual ? (
      <Link className={estilo} href={href}>
        {conteudo}
      </Link>
    ) : (
      <button type="button" className={estilo} disabled>
        {conteudo}
      </button>
    );
  }

  return (
    <>
      <span
        role="status"
        className="px-2 text-xs font-semibold text-[var(--muted-foreground)]"
      >
        {atual
          ? "Recesso " + atual.ano
          : selecionados.size
            ? "Marque apenas um recesso"
            : "Marque um recesso para habilitar as ações"}
      </span>
      {!!selecionados.size && (
        <button
          type="button"
          className="px-2 text-xs underline"
          onClick={() => selecionar([...selecionados], false)}
        >
          Desmarcar
        </button>
      )}
      {acao(Eye, "Visualizar", base + visualizar)}
      {podeGerenciar && (
        <>
          {acao(
            Pencil,
            "Editar recesso",
            `/recesso-forense/novo?editar=${atual?.id}`,
          )}
          {acao(
            Copy,
            "Clonar cadastro anual",
            `/recesso-forense/novo?clonar=${atual?.id}`,
          )}
        </>
      )}
      {proprio && acao(FileText, "Meu espelho do recesso", base + "/espelho")}
      {podeHomologar &&
        acao(
          ClipboardCheck,
          "Homologação e autorização da SECAD",
          base + "/homologacao",
        )}
      {podeVerFolha && acao(Wallet, "Folha SEPAG / SECAP", base + "/folha")}
      {!somenteFolha &&
        acao(
          ListChecks,
          "Acompanhamento do Recesso Forense",
          base + "/acompanhamento",
        )}
      {podeGerenciarConvocacoes &&
        acao(CalendarDays, "Portarias e servidores", base + "/convocacoes")}
      {podeGerenciar && (
        <ExcluirRecessoForenseButton
          action={excluirRecessoForenseAction}
          recessoId={atual?.id ?? ""}
          ano={atual?.ano ?? 0}
          disabled={!atual?.podeExcluir}
        />
      )}
    </>
  );
}
