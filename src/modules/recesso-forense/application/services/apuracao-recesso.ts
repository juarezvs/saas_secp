// Dias trabalhados são preservados no fechamento. A previsão de usufruto é em dobro.
export function diasDeFolga(diasTrabalhados: number) {
  return diasTrabalhados * 2;
}

export function horas(minutos: number) {
  return [Math.floor(minutos / 60), minutos % 60]
    .map((v) => String(v).padStart(2, "0"))
    .join(":");
}
export function minutos(hora: string) {
  const [h, m] = hora.split(":").map(Number);
  return h * 60 + m;
}
export function periodo(ano: number, mes: number) {
  if (mes !== 1 && mes !== 12) throw new Error("Competência fora do recesso");
  return {
    gte: new Date(Date.UTC(ano, mes - 1, mes === 12 ? 20 : 1)),
    lte: new Date(Date.UTC(ano, mes - 1, mes === 12 ? 31 : 6)),
  };
}
export type Escala = {
  dataConvocacao: Date;
  minutosPrevistos: number;
  escolha: string;
  chefiaId: string | null;
  convocacao: {
    chefiaResponsavelId: string | null;
    limiteDiarioMinutos: number;
  };
};
export type ChefiaDaEscala = {
  chefiaId: string | null;
  convocacao: { chefiaResponsavelId: string | null };
};
export function chefiaDoMes(dias: ChefiaDaEscala[]) {
  const ids = new Set(
    dias.map((d) => d.chefiaId ?? d.convocacao.chefiaResponsavelId),
  );
  return ids.size === 1 ? [...ids][0] : null;
}
type Ponto = {
  dataReferencia: Date;
  minutosTrabalhados: number;
  primeiraEntrada: Date | null;
  ultimaSaida: Date | null;
};
export function minutosDoEspelho(p?: Ponto) {
  return p?.primeiraEntrada && p.ultimaSaida
    ? Math.max(0, p.minutosTrabalhados)
    : 0;
}

export function cargaConvocada(
  dia: { status: string; minutosPrevistos: number; minutosTrabalhados: number },
  limite: number,
  real: number,
) {
  const previsto = dia.minutosPrevistos || limite;
  const valido = ["CONVOCADO", "DEVOLVIDO"].includes(dia.status)
    ? Math.min(real, previsto)
    : dia.minutosTrabalhados;
  return { previsto, real, valido, excesso: Math.max(0, real - previsto) };
}

export function apurarRecesso(
  ano: number,
  mes: number,
  escala: Escala[],
  pontos: Ponto[],
  hoje: string,
) {
  const { gte, lte } = periodo(ano, mes);
  const dias: Array<{
    data: string;
    previsto: number;
    real: number;
    valido: number;
    excesso: number;
    situacao: string;
    escolha?: string;
  }> = [];
  for (
    const dt = new Date(gte);
    dt <= lte;
    dt.setUTCDate(dt.getUTCDate() + 1)
  ) {
    const data = dt.toISOString().slice(0, 10);
    const dia = escala.find((d) => +d.dataConvocacao === +dt);
    const p = pontos.find((d) => +d.dataReferencia === +dt);
    const previsto = dia
      ? dia.minutosPrevistos || dia.convocacao.limiteDiarioMinutos
      : 0;
    const real = minutosDoEspelho(p);
    const valido = Math.min(real, previsto);
    const situacao = real
      ? dia
        ? "Convocado"
        : "Sem convocação"
      : p?.primeiraEntrada || p?.ultimaSaida
        ? "Incompleto"
        : !dia
          ? "Sem escala"
          : data >= hoje
            ? "Aguardando"
            : "Falta";
    dias.push({
      data,
      previsto,
      real,
      valido,
      excesso: dia ? real - valido : 0,
      situacao,
      escolha: dia?.escolha,
    });
  }
  const soma = (campo: "real" | "valido" | "excesso" | "previsto") =>
    dias.reduce((n, d) => n + d[campo], 0);
  const pecunia = dias.filter((d) => d.valido > 0 && d.escolha === "PECUNIA");
  return {
    dias,
    pecunia,
    real: soma("real"),
    valido: soma("valido"),
    excesso: soma("excesso"),
    previsto: soma("previsto"),
    folgas: dias.filter((d) => d.valido > 0 && d.escolha === "FOLGA").length,
  };
}
