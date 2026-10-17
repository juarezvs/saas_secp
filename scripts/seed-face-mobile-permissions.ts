import { prisma } from "@/shared/infrastructure/database/prisma";

// Catalog only: never grants permissions, enables policies, or changes real users.
const entries = [
  ["face-mobile", "consultar", "administracao"], ["face-mobile", "politicas", "gerenciar"],
  ["face-mobile", "areas", "gerenciar"], ["face-mobile", "dispositivos", "gerenciar"],
  ["face-mobile", "biometrias", "gerenciar"], ["face-mobile", "auditoria", "consultar"],
  ["face-mobile", "totens", "gerenciar"],
  ["mobile", "utilizar", "proprio"], ["mobile", "dispositivo:cadastrar", "proprio"],
  ["face-mobile", "capturar", "proprio"], ["face-mobile", "cadastro-assistido", "executar"],
];
async function main() {
  for (const [recurso, acao, escopo] of entries) {
    const codigo = `${recurso}:${acao}:${escopo}`;
    await prisma.permissao.upsert({ where: { codigo }, update: {}, create: { codigo, recurso, acao, escopo, descricao: `SECP Face/Mobile — ${acao} (${escopo})` } });
  }
  console.log("Catálogo Face/Mobile atualizado; nenhuma permissão concedida ou modalidade habilitada.");
}
main().finally(() => prisma.$disconnect());
