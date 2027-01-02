import { limiteMensal } from "./limite-pecunia";
import type { apurarRecesso } from "./apuracao-recesso";

type Resumo = ReturnType<typeof apurarRecesso>;
type Ponto = {
  primeiraEntrada: Date | null;
  saidaIntervalo: Date | null;
  retornoIntervalo: Date | null;
  ultimaSaida: Date | null;
};
export type RelogioRecesso = {
  data: string;
  fuso: string;
  inicio: number | null;
  acumulado: number;
  taxa: number | null;
};

export function turnoAberto(p: Ponto | undefined, agora: number) {
  if (!p?.primeiraEntrada || p.ultimaSaida || +p.primeiraEntrada > agora)
    return null;
  const entrada = +p.primeiraEntrada;
  if (!p.saidaIntervalo)
    return p.retornoIntervalo ? null : { inicio: entrada, acumulado: 0 };
  const pausa = +p.saidaIntervalo;
  if (pausa < entrada || pausa > agora) return null;
  const acumulado = pausa - entrada;
  const inicio = p.retornoIntervalo ? +p.retornoIntervalo : null;
  if (inicio !== null && (inicio < pausa || inicio > agora)) return null;
  return { inicio, acumulado };
}

export function projetarRecesso(
  resumo: Resumo,
  centavos: number | null,
  turno: RelogioRecesso | null,
  agora: number,
) {
  const original = { resumo, centavos, segundos: null };
  if (
    !turno ||
    new Intl.DateTimeFormat("sv-SE", { timeZone: turno.fuso }).format(agora) !==
      turno.data
  )
    return original;
  const dia = resumo.dias.find((d) => d.data === turno.data);
  if (!dia || dia.situacao !== "Incompleto") return original;

  const segundos = Math.floor(
    (turno.acumulado +
      (turno.inicio === null ? 0 : Math.max(0, agora - turno.inicio))) /
      1000,
  );
  const computados = Math.min(segundos, dia.previsto * 60);
  const real = Math.floor(segundos / 60);
  const valido = Math.floor(computados / 60);
  const excesso = dia.previsto ? real - valido : 0;
  const atual = { ...dia, real, valido, excesso };
  const pagar = dia.escolha === "PECUNIA" && computados > 0;
  let valor = centavos;
  const restante =
    Math.max(
      0,
      limiteMensal - resumo.pecunia.reduce((s, d) => s + d.valido, 0),
    ) * 60;
  if (pagar && valor !== null && restante > 0) {
    const parcial = (turno.taxa ?? 0) * Math.min(computados, restante);
    valor =
      turno.taxa === null
        ? null
        : valor + Math.round(parcial + Number.EPSILON * parcial);
  }
  return {
    centavos: valor,
    segundos,
    resumo: {
      ...resumo,
      dias: resumo.dias.map((d) => (d === dia ? atual : d)),
      real: resumo.real + real,
      valido: resumo.valido + valido,
      excesso: resumo.excesso + excesso,
      pecunia: pagar ? [...resumo.pecunia, atual] : resumo.pecunia,
      folgas: resumo.folgas + Number(dia.escolha === "FOLGA" && valido > 0),
    },
  };
}
