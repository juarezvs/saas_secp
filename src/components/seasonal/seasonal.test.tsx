// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { getSeasonalTheme } from "@/lib/seasonal-theme";
import { SeasonalDashboardBanner } from "./SeasonalDashboardBanner";
import { SeasonalLoginOverlay } from "./SeasonalLoginOverlay";

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(location.search),
}));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  sessionStorage.clear();
  history.replaceState(null, "", "/");
  vi.unstubAllEnvs();
});

it.each([
  ["2026-12-18T03:59:59Z", null],
  ["2026-12-18T04:00:00Z", "natal"],
  ["2026-12-26T03:59:59Z", "natal"],
  ["2026-12-26T04:00:00Z", "ano-novo"],
  ["2027-01-02T03:59:59Z", "ano-novo"],
  ["2027-01-02T04:00:00Z", "recesso"],
  ["2027-01-07T03:59:59Z", "recesso"],
  ["2027-01-07T04:00:00Z", null],
  ["2027-07-25T04:00:00Z", null],
])("usa o calendário de Manaus em %s", (iso, theme) => {
  expect(getSeasonalTheme(new Date(iso))).toBe(theme);
});

it("troca o tema de uma aba aberta sem recarregar à meia-noite", () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-26T03:59:59Z"));
  vi.stubEnv("NEXT_PUBLIC_SEASONAL_THEME", "");
  render(<SeasonalDashboardBanner />);
  screen.getByText("Feliz Natal");
  act(() => vi.advanceTimersByTime(1500));
  screen.getByText("Feliz Ano Novo");
});

it("oculta só a faixa na sessão e libera o tema seguinte", () => {
  history.replaceState(null, "", "/?tema=natal");
  const contents = () => (
    <>
      <SeasonalDashboardBanner />
      <SeasonalLoginOverlay />
    </>
  );
  const view = render(contents());
  fireEvent.click(screen.getByRole("button", { name: /Ocultar aviso/ }));
  expect(sessionStorage.getItem("secp_seasonal_banner_dismissed")).toBe(
    "natal",
  );
  view.unmount();
  const next = render(contents());
  expect(screen.queryByRole("button")).toBeNull();
  screen.getByText("Feliz Natal • Recesso forense");
  history.replaceState(null, "", "/?tema=ano-novo");
  next.rerender(contents());
  screen.getByText("Feliz Ano Novo • Recesso forense");
  screen.getByRole("button");
});

it("prioriza a URL sobre a configuração e não monta elementos no padrão", () => {
  vi.stubEnv("NEXT_PUBLIC_SEASONAL_THEME", "recesso");
  const contents = () => (
    <>
      <SeasonalDashboardBanner />
      <SeasonalLoginOverlay />
    </>
  );
  const view = render(contents());
  expect(
    screen.getAllByText("Recesso forense", { selector: ":not([aria-hidden])" }),
  ).toHaveLength(2);
  history.replaceState(null, "", "/?tema=default");
  view.rerender(contents());
  expect(view.container.innerHTML).toBe("");
});
