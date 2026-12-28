// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import {
  obterDashboardHrefPorPerfil,
  obterTipoDashboardPorPerfil,
} from "@/modules/auth/application/services/resolver-perfil-ativo";
import { permissoesRecesso } from "@/modules/auth/application/services/permissoes-recesso";
import { DashboardSepag } from "./dashboard-sepag";

vi.mock("@/components/layout/page-header", () => ({
  PageHeader: ({ titulo }: { titulo: string }) => <h1>{titulo}</h1>,
}));
vi.mock("@/modules/favoritos/presentation/dashboard-favorito-card", () => ({
  DashboardFavoritoCard: () => <span>Favorito salvo</span>,
}));
afterEach(cleanup);

const perfil = {
  id: "1",
  codigo: "SEPAG",
  nome: "Pagamento",
  permissoes: permissoesRecesso("SEPAG", [
    "sepag:consultar:seccional",
    "recesso:folha:seccional",
    "horas-extras:cadastrar-autorizacao:seccional",
    "relatorios-gerenciais:consultar:global",
  ]),
};

it("abre o painel da SEPAG mesmo com permissões compartilhadas com outros perfis", () => {
  expect(
    obterTipoDashboardPorPerfil({
      ...perfil,
      permissoes: [...perfil.permissoes, "marcacoes:consultar:proprio"],
    }),
  ).toBe("SEPAG");
  expect(obterDashboardHrefPorPerfil(perfil)).toBe("/dashboard");
  expect(obterTipoDashboardPorPerfil({ ...perfil, codigo: "SECAP" })).toBe(
    "SECAP",
  );
  expect(obterTipoDashboardPorPerfil({ ...perfil, codigo: "OUTRO" })).toBe(
    "GENERICO",
  );
});

it("exibe os quatro atalhos com os destinos autorizados para a SEPAG", () => {
  render(
    <DashboardSepag
      permissoes={perfil.permissoes}
      horasExtrasAtivo
      favoritos={[]}
    />,
  );
  expect(screen.getByRole("heading").textContent).toBe("Dashboard SEPAG");
  const links = screen.getAllByRole("link");
  expect(links.map((link) => link.getAttribute("href"))).toEqual([
    "/central-sepag",
    "/recesso-forense",
    "/horas-extras/autorizacoes",
    "/relatorios",
  ]);
  expect(
    links.map((link) => link.querySelector("span.text-sm")?.textContent),
  ).toEqual([
    "Central de Conferência Financeira",
    "Recesso Forense",
    "Horas Extras",
    "Relatórios Gerenciais",
  ]);
});

it("respeita o bloqueio seccional de horas extras e preserva os favoritos", () => {
  render(
    <DashboardSepag
      permissoes={perfil.permissoes}
      horasExtrasAtivo={false}
      favoritos={[
        {
          id: "f",
          itemCatalogo: "/relatorios",
          titulo: "Relatórios",
          descricao: "",
          href: "/relatorios",
          ordem: 1,
        },
      ]}
    />,
  );
  expect(screen.queryByText("Horas Extras")).toBeNull();
  expect(screen.getAllByRole("link")).toHaveLength(3);
  expect(screen.getByText("Favorito salvo")).toBeTruthy();
});

it("não libera outros destinos pela mera associação ao perfil", () => {
  render(
    <DashboardSepag
      permissoes={["sepag:consultar:seccional"]}
      horasExtrasAtivo
      favoritos={[]}
    />,
  );
  expect(screen.getAllByRole("link")).toHaveLength(1);
  expect(screen.getByRole("link").getAttribute("href")).toBe("/central-sepag");
});
