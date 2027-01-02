import { notFound } from "next/navigation";
import { prisma } from "@/shared/infrastructure/database/prisma";
import { carregarCentral, contexto } from "@/modules/sepag/consulta";
import { Central } from "@/modules/sepag/central";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ recesso?: string }>;
}) {
  const { acesso, recessos } = await contexto();
  const { recesso } = await searchParams;
  const atual = recesso ? recessos.find((r) => r.id === recesso) : recessos[0];
  if (recesso && !atual) notFound();
  const dados = atual?.orgaoId
    ? await carregarCentral(prisma, atual.id, atual.orgaoId)
    : null;
  return (
    <main className="space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            SEPAG · Recesso forense
          </p>
          <h1 className="text-xl font-semibold text-[#002f6c]">
            Central de Conferência Financeira
          </h1>
        </div>
        {atual && (
          <form className="flex gap-2">
            <select
              aria-label="Órgão e recesso"
              name="recesso"
              defaultValue={atual.id}
              className="rounded-lg border bg-white p-2 text-sm"
            >
              {recessos.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.orgao?.sigla} · {r.ano}/{r.ano + 1}
                  {r.emConferencia ? " · Prévia" : ""}
                </option>
              ))}
            </select>
            <button className="rounded-lg bg-[#002f6c] px-4 text-sm text-white">
              Abrir
            </button>
          </form>
        )}
      </header>
      {!dados || !atual ? (
        <p>
          {atual
            ? "Aguardando a liberação do recesso para a folha."
            : "Nenhum recesso disponível no seu órgão."}
        </p>
      ) : (
        <Central
          key={atual.id + String(dados.previa)}
          podeDevolver={
            acesso.perfilAtivoCodigo === "SEPAG" &&
            acesso.permissoes.includes("recesso:gerenciar:seccional")
          }
          previa={dados.previa}
          recesso={atual.id}
          linhas={dados.linhas}
          permissoes={acesso.permissoes.filter((p) => p.startsWith("sepag:"))}
        />
      )}
    </main>
  );
}
