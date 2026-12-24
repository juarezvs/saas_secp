// Perfis SEPAG antigos podem carregar as permissões usadas pela gestão do recesso.
// Preserve o acesso existente à folha sem liberar a simulação ou decisões da SECAD.
export function permissoesRecesso(codigo: string, permissoes: string[]) {
  if (codigo.toUpperCase() !== "SEPAG") return permissoes;
  const folha = permissoes.some((p) =>
    [
      "recesso:gerenciar:global",
      "recesso:gerenciar:seccional",
      "recesso:folha:seccional",
      "recesso:folha:global",
    ].includes(p),
  );
  return [
    ...permissoes.filter((p) => !p.startsWith("recesso:")),
    ...(folha ? ["recesso:folha:seccional"] : []),
  ];
}
