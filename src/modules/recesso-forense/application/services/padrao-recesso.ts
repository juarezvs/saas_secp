import type { PadraoSarh } from "@/modules/contracheque/infrastructure/oracle/contracheque-oracle.repository";
import type { BaseFolha } from "./folha-recesso";

export type BaseAcompanhamento = BaseFolha & {
  porDia?: Record<string, BaseFolha>;
};

const niveis = new Map([
  [111100, "NS"],
  [111101, "NI"],
  [111102, "NA"],
]);
const positivo = (n: number | null): n is number =>
  n !== null && Number.isSafeInteger(n) && n > 0;
const percentual = (valor: number, taxa: number) =>
  Math.round((valor * taxa) / 100);

function compor(base: BaseFolha, p: PadraoSarh, codigo: number) {
  const { vencimento, gaj, anuenios } = p;
  if (
    !p.classe ||
    !p.padrao ||
    p.nivel !== niveis.get(codigo) ||
    !positivo(vencimento)
  )
    return;
  const padrao = p.classe + "-" + p.padrao.padStart(2, "0");
  const antigos = base.rubricas
    .filter((r) => r.codigo === codigo)
    .reduce((s, r) => s + r.centavos, 0);
  const rubricas: BaseFolha["rubricas"] = [];
  for (const r of base.rubricas) {
    // A folha pode conter duas frações do vencimento e da GAJ. A tabela é mensal.
    if (r.codigo === codigo || r.codigo === 112039) {
      if (rubricas.some((x) => x.codigo === r.codigo)) continue;
      const centavos = r.codigo === codigo ? vencimento : gaj;
      if (!positivo(centavos)) return;
      rubricas.push({
        ...r,
        centavos,
        descricao: r.descricao + " · " + padrao,
      });
      continue;
    }
    // Só atualizar parcelas cuja incidência integral é comprovada na ficha.
    const taxa = [112099, 112100, 112101].includes(r.codigo)
      ? 35
      : r.codigo === 114004
        ? anuenios
        : null;
    if (
      taxa &&
      taxa > 0 &&
      antigos !== vencimento &&
      r.centavos === percentual(antigos, taxa)
    ) {
      rubricas.push({
        ...r,
        centavos: percentual(vencimento, taxa),
        descricao: r.descricao + " · " + padrao,
      });
    } else rubricas.push(r);
  }
  return {
    ...base,
    descricao:
      base.descricao +
      " · Padrão " +
      padrao +
      " vigente desde " +
      p.inicio.split("-").reverse().join("/"),
    rubricas,
    centavos: rubricas.reduce((s, r) => s + r.centavos, 0),
  };
}

export function aplicarPadrao(
  base: BaseFolha,
  datas: string[],
  historico: PadraoSarh[],
): BaseAcompanhamento | undefined {
  const codigos = new Set(
    base.rubricas.filter((r) => niveis.has(r.codigo)).map((r) => r.codigo),
  );
  if (!codigos.size) return base;
  if (codigos.size !== 1) return;
  const [codigo] = codigos;
  const porDia: Record<string, BaseFolha> = {};
  const calculadas = new Map<PadraoSarh, BaseFolha>();
  let principal: BaseFolha | undefined;
  for (const data of [...new Set(datas)].sort()) {
    const p = historico.find((x) => x.inicio <= data && data <= x.fim);
    if (!p) return;
    const vigente = calculadas.get(p) ?? compor(base, p, codigo);
    if (!vigente) return;
    calculadas.set(p, vigente);
    porDia[data] = vigente;
    principal = vigente;
  }
  if (!principal) return;
  return calculadas.size === 1 ? principal : { ...principal, porDia };
}
