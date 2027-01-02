import type { ResultadoCalculoApuracaoDiaria } from "@/modules/apuracao/application/services/calcular-apuracao-diaria.service";

export function atrasoDisponivel(
  dia: {
    resultado: string;
    minutosDebito: number;
    primeiraEntrada: Date | null;
    ultimaSaida: Date | null;
  },
  inicio: string | undefined | null,
  fuso: string,
) {
  if (
    dia.resultado !== "DEBITO" ||
    !dia.primeiraEntrada ||
    !dia.ultimaSaida ||
    !inicio ||
    !/^([01]\d|2[0-3]):[0-5]\d$/.test(inicio)
  )
    return 0;
  const entrada = new Intl.DateTimeFormat("pt-BR", {
    timeZone: fuso,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(dia.primeiraEntrada);
  const min = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));
  return Math.max(0, Math.min(dia.minutosDebito, min(entrada) - min(inicio)));
}

export function compensarAtraso(
  dia: ResultadoCalculoApuracaoDiaria,
  minutos: number,
) {
  if (!minutos) return dia;
  if (dia.resultado !== "DEBITO" || minutos < 0 || minutos > dia.minutosDebito)
    throw Error("Compensação inválida.");
  const debito = dia.minutosDebito - minutos;
  const ocorrencias = dia.ocorrencias
    .filter((o) => o.tipo !== "DEBITO" || debito > 0)
    .map((o) => (o.tipo === "DEBITO" ? { ...o, minutos: debito } : o));
  const pendente = ocorrencias.some((o) =>
    ["MARCACAO_INCOMPLETA", "INTERVALO_INVALIDO", "FALTA", "DEBITO"].includes(
      o.tipo,
    ),
  );
  return {
    ...dia,
    ocorrencias,
    minutosDebito: debito,
    resultado: debito ? ("DEBITO" as const) : ("REGULAR" as const),
    status: pendente ? ("INCONSISTENTE" as const) : ("CALCULADA" as const),
  };
}
