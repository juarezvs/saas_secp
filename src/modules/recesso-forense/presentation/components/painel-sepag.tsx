"use client";

import { useState } from "react";

const etapas = {
  envio: "Falta enviar espelho",
  chefia: "Pendente de homologação pela chefia",
  secad: "Aguardando autorização da SECAD",
  folha: "Apto para a folha",
  semPagamento: "Autorizado sem pecúnia a pagar",
};
export type LinhaSepag = {
  chave: string;
  nome: string;
  matricula: string;
  mes: number;
  chefia: string;
  etapa: keyof typeof etapas;
  devolvido: boolean;
};
const normalizar = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
export function PainelSepag({
  ano,
  linhas,
}: {
  ano: number;
  linhas: LinhaSepag[];
}) {
  const [mes, setMes] = useState("");
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState("");
  const termos = normalizar(busca).split(/\s+/);
  const visiveis = linhas
    .filter((l) => {
      const texto = normalizar([l.nome, l.matricula, l.chefia].join(" "));
      return (
        (!mes || l.mes === Number(mes)) &&
        termos.every((t) => texto.includes(t))
      );
    })
    .sort(
      (a, b) =>
        a.chefia.localeCompare(b.chefia, "pt-BR") ||
        b.mes - a.mes ||
        a.nome.localeCompare(b.nome, "pt-BR"),
    );
  const resultado = visiveis.filter((l) => !filtro || l.etapa === filtro);
  const campo = "h-10 rounded-lg border bg-[var(--card)] px-3 text-sm";
  return (
    <>
      <div className="flex flex-wrap gap-3">
        <input
          className={campo + " min-w-0 flex-auto"}
          type="search"
          aria-label="Servidor, matrícula ou chefia"
          placeholder="Servidor, matrícula ou chefia"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
        />
        <select
          className={campo}
          value={mes}
          aria-label="Competência"
          onChange={(e) => setMes(e.target.value)}
        >
          <option value="">Ambas as competências</option>
          <option value="12">Dezembro/{ano}</option>
          <option value="1">Janeiro/{ano + 1}</option>
        </select>
        <button
          className={campo}
          onClick={() => {
            setBusca("");
            setMes("");
            setFiltro("");
          }}
        >
          Limpar filtros
        </button>
      </div>
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
        {Object.entries(etapas).map(([key, label]) => (
          <button
            key={key}
            aria-pressed={filtro === key}
            onClick={() => setFiltro(filtro === key ? "" : key)}
            className="rounded-xl border bg-[var(--card)] p-3 text-left text-xs font-semibold hover:border-blue-500 aria-pressed:bg-blue-900 aria-pressed:text-white"
          >
            <span className="block text-xl tabular-nums">
              {visiveis.filter((l) => l.etapa === key).length}
            </span>
            {label}
          </button>
        ))}
      </div>
      <p className="text-xs text-[var(--muted-foreground)]">
        Cada espelho corresponde a um servidor em uma competência. Selecione uma
        situação para filtrar. A folha inclui apenas horas em pecúnia
        autorizadas pela SECAD.
      </p>
      {resultado.length ? (
        <div className="overflow-x-auto rounded-xl border">
          <table className="w-full text-left text-sm">
            <thead className="bg-[var(--muted)]">
              <tr>
                {[
                  "Chefia do recesso",
                  "Competência",
                  "Servidor",
                  "Situação",
                ].map((t) => (
                  <th key={t} scope="col" className="p-3">
                    {t}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {resultado.map((l) => (
                <tr key={l.chave} className="border-t">
                  <td className="p-3">{l.chefia}</td>
                  <td className="p-3">
                    {l.mes === 12 ? "Dezembro/" + ano : "Janeiro/" + (ano + 1)}
                  </td>
                  <th scope="row" className="p-3">
                    {l.nome}
                    <span className="block text-xs font-normal">
                      {l.matricula}
                    </span>
                  </th>
                  <td className="p-3">
                    {l.devolvido
                      ? "Devolvido · Falta reenviar"
                      : etapas[l.etapa]}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p role="status">Nenhum espelho encontrado.</p>
      )}
    </>
  );
}
