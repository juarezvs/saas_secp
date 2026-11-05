export function selecionarServidorDoEspelho<T extends { id: string }>(params: {
  servidoresPermitidos: T[];
  servidorProprio: T | null;
  servidorId?: string;
  perfilProprioAtivo: boolean;
  perfilChefiaAtivo: boolean;
}): T | null {
  if (params.perfilProprioAtivo) return params.servidorProprio;
  const selecionado = params.servidoresPermitidos.find(s => s.id === params.servidorId);
  return selecionado ?? (params.perfilChefiaAtivo ? params.servidorProprio : null);
}
