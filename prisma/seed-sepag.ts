import type { PrismaClient } from "../src/generated/prisma/client";

const acoes = {
  "ajustar-base":
    "Ajustar rubricas e bases diárias do recesso antes da confirmação",
  consultar: "Consultar memórias e histórico da conferência",
  conferir: "Conferir valores e registrar pendências",
  confirmar: "Confirmar lotes de folha",
  exportar: "Exportar lotes confirmados",
  conciliar: "Conciliar lançamentos com o SARH",
};

export async function prepararSepag(db: PrismaClient) {
  await db.$transaction(
    async (tx) => {
      const perfil = await tx.perfil.upsert({
        where: { codigo: "SEPAG" },
        update: {},
        create: {
          codigo: "SEPAG",
          nome: "SEPAG",
          descricao: "Conferência financeira do recesso forense",
          sistema: true,
          global: false,
        },
      });
      const direitos = Object.entries(acoes).map(([acao, descricao]) => ({
        recurso: "sepag",
        acao,
        descricao,
      }));
      direitos.push(
        {
          recurso: "recesso",
          acao: "consultar",
          descricao: "Consultar recessos da seccional.",
        },
        {
          recurso: "recesso",
          acao: "gerenciar",
          descricao: "Administrar o recesso forense da seccional.",
        },
        {
          recurso: "recesso",
          acao: "aceitar",
          descricao: "Autorizar períodos homologados da seccional.",
        },
        {
          recurso: "recesso",
          acao: "folha",
          descricao:
            "Consultar a folha de recesso aceita pela SECAD na seccional.",
        },
      );
      for (const direito of direitos) {
        const codigo = [direito.recurso, direito.acao, "seccional"].join(":");
        const p = await tx.permissao.upsert({
          where: { codigo },
          create: { ...direito, codigo, escopo: "seccional" },
          update: {},
        });
        await tx.perfilPermissao.createMany({
          data: [{ perfilId: perfil.id, permissaoId: p.id }],
          skipDuplicates: true,
        });
      }
      for (const [ordem, itemCatalogo] of [
        "/central-sepag",
        "/recesso-forense",
      ].entries()) {
        const where = { perfilId: perfil.id, itemCatalogo };
        if (!(await tx.menuItemPerfil.findFirst({ where })))
          await tx.menuItemPerfil.create({
            data: { ...where, ordem: ordem + 1 },
          });
      }
    },
    { isolationLevel: "Serializable" },
  );
}
