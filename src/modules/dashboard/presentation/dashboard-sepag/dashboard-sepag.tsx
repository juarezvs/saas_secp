import {
  BarChart3,
  Calculator,
  CalendarClock,
  CalendarRange,
  Wallet,
} from "lucide-react";
import { possuiAlgumaPermissaoNaLista } from "@/modules/auth/application/services/permissao-utils";
import type { FavoritoUsuarioPerfilDto } from "@/modules/favoritos/application/favoritos-usuario-perfil.service";
import { DashboardFavoritoCard } from "@/modules/favoritos/presentation/dashboard-favorito-card";
import { buscarItemCatalogoMenu } from "@/modules/menus/domain/menu-catalogo";
import { DashboardAtalho } from "../components/dashboard-atalho";
import { DashboardPerfilShell } from "../components/dashboard-perfil-shell";

const atalhos = [
  {
    href: "/central-sepag",
    titulo: "Central de Conferência Financeira",
    descricao:
      "Confira os valores do recesso e concilie os pagamentos com o SARH.",
    icon: Calculator,
  },
  {
    href: "/recesso-forense",
    titulo: "Recesso Forense",
    descricao: "Gerencie portarias, convocações, homologações e folha.",
    icon: CalendarRange,
  },
  {
    href: "/horas-extras/autorizacoes",
    titulo: "Horas Extras",
    descricao:
      "Acesse as autorizações de serviço extraordinário disponíveis para o seu perfil.",
    icon: CalendarClock,
  },
  {
    href: "/relatorios",
    titulo: "Relatórios Gerenciais",
    descricao: "Consulte os relatórios disponíveis para a SEPAG.",
    icon: BarChart3,
  },
];

type Props = {
  permissoes: string[];
  horasExtrasAtivo: boolean;
  favoritos: FavoritoUsuarioPerfilDto[];
};

export function DashboardSepag({
  permissoes,
  horasExtrasAtivo,
  favoritos,
}: Props) {
  const visiveis = atalhos.filter(({ href }) => {
    if (!horasExtrasAtivo && href === "/horas-extras/autorizacoes")
      return false;
    const item = buscarItemCatalogoMenu(href);
    return possuiAlgumaPermissaoNaLista(permissoes, item?.permissoes ?? []);
  });

  return (
    <DashboardPerfilShell
      eyebrow="Folha de pagamento"
      title="Dashboard SEPAG"
      description="Acesse as rotinas de conferência financeira e os relatórios da sua seccional."
      icon={Wallet}
    >
      <nav
        aria-label="Atalhos da SEPAG"
        className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        {visiveis.map((atalho) => (
          <DashboardAtalho key={atalho.href} {...atalho} />
        ))}
        {!visiveis.length && (
          <p className="col-span-full text-sm text-muted-foreground">
            Nenhum dos atalhos da SEPAG está habilitado para este perfil na
            seccional atual.
          </p>
        )}
      </nav>
      {favoritos.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-base font-semibold">Meus favoritos</h2>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {favoritos.map((favorito, indice) => (
              <DashboardFavoritoCard
                key={favorito.id}
                favorito={favorito}
                indice={indice}
              />
            ))}
          </div>
        </section>
      )}
    </DashboardPerfilShell>
  );
}
