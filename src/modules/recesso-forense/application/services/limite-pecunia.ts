export const limiteMensal = 44 * 60;
export const minutosFolga = 6 * 60;
export function converterExcedente(minutos: number) {
  const excedente = Math.max(0, minutos - limiteMensal);
  const credito = excedente * 2;
  return {
    pagos: Math.min(minutos, limiteMensal),
    excedente,
    credito,
    folgas: Math.floor(credito / minutosFolga),
    saldo: credito % minutosFolga,
  };
}

// Repartição cronológica por servidor, antes de agrupar por unidade ou portaria.
export function ratearPecunia<T extends { data: string }>(
  dias: T[],
  duracao: (d: T) => number,
) {
  const acumulado = new Map<string, number>();
  return [...dias]
    .sort((a, b) => a.data.localeCompare(b.data))
    .map((dia) => {
      const mes = dia.data.slice(0, 7);
      const antes = acumulado.get(mes) ?? 0;
      const minutos = duracao(dia);
      const pagos = Math.min(minutos, Math.max(0, limiteMensal - antes));
      acumulado.set(mes, antes + minutos);
      return { dia, pagos, excedente: minutos - pagos };
    });
}
export const minutosPagos = (dia: {
  minutos: number;
  excedente?: number;
  escolha?: string;
}) => (dia.escolha === "FOLGA" ? 0 : dia.minutos - (dia.excedente ?? 0));

// O resíduo de uma competência não completa dias em outra.
export function folgasConvertidas(
  dias: { data: string; excedente?: number }[],
) {
  const porMes = new Map<string, number>();
  for (const d of dias) {
    const mes = d.data.slice(0, 7);
    porMes.set(mes, (porMes.get(mes) ?? 0) + (d.excedente ?? 0) * 2);
  }
  return Array.from(porMes.values()).reduce(
    (s, minutos) => s + Math.floor(minutos / minutosFolga),
    0,
  );
}
