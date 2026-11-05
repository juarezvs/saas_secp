type AfastamentoSarhEfeito = {
  ativo: boolean;
  categoria: string;
  origemTabela: string;
  tipoDescricao: string | null;
};

export function afastamentoSarhContaComoJornada(afastamento: AfastamentoSarhEfeito) {
  if (!afastamentoSarhDeveImpactarApuracao(afastamento)) return false;
  const descricao = (afastamento.tipoDescricao ?? "")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toUpperCase()
    .replace(/\s+/g, " ")
    .trim();
  return descricao.startsWith("VIAGEM A SERVICO") ||
    descricao.startsWith("CONCESSAO COMPENSATORIA");
}

export function afastamentoSarhDeveImpactarApuracao(afastamento: AfastamentoSarhEfeito) {
  if (!afastamento.ativo) return false;
  const normalizar = (valor: string) => valor.normalize("NFD").replace(/\p{Diacritic}/gu, "").toUpperCase().trim();
  const ferias = [afastamento.categoria, afastamento.origemTabela].some((valor) => normalizar(valor).includes("FERIAS"));
  // O SARH pode manter MARCADA durante o gozo. A vigência é delimitada
  // por dataInicio/dataFim pelos consumidores, sem depender da baixa no RH.
  return !ferias || ["MARCADA", "GOZADA"].includes(normalizar(afastamento.tipoDescricao ?? ""));
}
