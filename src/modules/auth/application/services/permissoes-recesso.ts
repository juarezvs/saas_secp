// A compatibilidade cria aliases globais para permissões seccionais.
// A SEPAG administra somente o recesso das seccionais autorizadas.
export function permissoesRecesso(codigo: string, permissoes: string[]) {
  if (codigo.toUpperCase() !== "SEPAG") return permissoes;
  return permissoes.filter(
    (p) => !p.startsWith("recesso:") || p.endsWith(":seccional"),
  );
}
