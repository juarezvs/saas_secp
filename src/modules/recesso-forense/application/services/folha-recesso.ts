import { ratearPecunia, minutosPagos } from "./limite-pecunia";
import { diasDeFolga } from "./apuracao-recesso";
export type BaseFolha = {
  centavos: number;
  competencia: string;
  descricao: string;
  rubricas: { codigo: number; descricao: string; centavos: number }[];
};
export type DiaFolha = {
  data: string;
  portaria: string;
  chefia: string;
  escolha: string;
  status: string;
  fluxo: string;
  previsto: number;
  trabalhado: number;
};
export type PessoaFolha = {
  id: string;
  nome: string;
  matricula: string;
  cargo: string;
  unidade: string;
  dias: DiaFolha[];
  base: BaseFolha | null;
  bases?: Record<string, BaseFolha | null>;
};
export const divisor = 12000;
export const moeda = (valor: number | null) =>
  valor === null
    ? "Indisponível"
    : (valor / 100).toLocaleString("pt-BR", {
        style: "currency",
        currency: "BRL",
      });
export const mesDia = (dia: DiaFolha) => Number(dia.data.slice(5, 7));
export function valorPecunia(
  minutos: number,
  base: number | undefined,
  percentual: number,
) {
  if (!minutos) return 0;
  return base
    ? Math.round((base * minutos * (100 + percentual)) / (100 * divisor))
    : null;
}
export function folhaServidor(
  p: PessoaFolha,
  percentual: number,
  simular: boolean,
  basesDiarias?: Record<string, number>,
) {
  const fator = 100 + percentual;
  const competencias = [
    ...new Set(
      p.dias
        .filter((d) => d.escolha === "PECUNIA")
        .map((d) => d.data.slice(0, 7)),
    ),
  ].sort();
  const baseMes = (mes: string) =>
    p.bases ? p.bases[mes] : p.base?.competencia === mes ? p.base : null;
  const referencias = competencias.map((competencia) => {
    const base = baseMes(competencia);
    return {
      competencia,
      base,
      hora: base ? Math.round(base.centavos / 200) : null,
      horaRecesso: valorPecunia(60, base?.centavos, percentual),
    };
  });
  const rateio = new Map(
    ratearPecunia(
      p.dias.filter((d) => d.escolha === "PECUNIA"),
      (d) =>
        simular && !d.trabalhado
          ? d.previsto
          : Math.min(d.trabalhado, d.previsto),
    ).map((x) => [x.dia, x]),
  );
  const dias = p.dias.map((d) => {
    const previsto = simular && !d.trabalhado;
    const minutos = previsto ? d.previsto : Math.min(d.trabalhado, d.previsto);
    const { pagos, excedente } = rateio.get(d) ?? {
      pagos: minutos,
      excedente: 0,
    };
    const credito =
      d.escolha === "FOLGA" ? minutos * 2 : Math.round((pagos * fator) / 100);
    return {
      ...d,
      minutos,
      excedente: excedente || undefined,
      credito,
      origem: previsto ? "Previsto" : d.trabalhado ? "Apurado" : "Sem ponto",
      valor:
        d.escolha === "PECUNIA"
          ? valorPecunia(
              pagos,
              basesDiarias?.[d.data] ?? baseMes(d.data.slice(0, 7))?.centavos,
              percentual,
            )
          : 0,
    };
  });
  const pecunia = dias.filter((d) => d.escolha === "PECUNIA" && d.minutos > 0);
  const folgas = dias.filter((d) => d.escolha === "FOLGA" && d.minutos > 0);
  const total = (mes?: number) => {
    const grupo = pecunia.filter((d) => !mes || mesDia(d) === mes);
    return grupo.some((d) => d.valor === null)
      ? null
      : grupo.reduce((s, d) => s + (d.valor ?? 0), 0);
  };
  return {
    ...p,
    dias,
    pecunia: pecunia.length,
    folgas: folgas.length,
    folgasComAdicional: diasDeFolga(folgas.length),
    minPecunia: pecunia.reduce((s, d) => s + minutosPagos(d), 0),
    minFolga: folgas.reduce((s, d) => s + d.minutos, 0),
    creditoFolga: folgas.reduce((s, d) => s + d.credito, 0),
    creditoPecunia: pecunia.reduce((s, d) => s + d.credito, 0),
    referencias,
    dezembro: total(12),
    janeiro: total(1),
    total: total(),
  };
}
export function diaAceito(d: DiaFolha) {
  return d.status === "ACEITO_SECAD" && d.fluxo === "ACEITO_SECAD";
}
export type LinhaFolha = ReturnType<typeof folhaServidor>;
export function filtrarFolha(
  pessoas: PessoaFolha[],
  percentual: number,
  mes: number,
  aceitos: boolean,
  previsto: boolean,
  busca: string,
) {
  const norm = (s: string) =>
    s
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .trim()
      .toLowerCase();
  return pessoas
    .filter((p) => norm(p.nome + " " + p.matricula).includes(norm(busca)))
    .flatMap((p) => {
      const dias = p.dias.filter(
        (d) => (!mes || mesDia(d) === mes) && (!aceitos || diaAceito(d)),
      );
      return dias.length
        ? [folhaServidor({ ...p, dias }, percentual, previsto)]
        : [];
    });
}
