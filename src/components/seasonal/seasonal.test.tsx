// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import HomePage from "@/app/page";
import { getSeasonalTheme } from "@/lib/seasonal-theme";
import {
  SeasonalHeader,
  SeasonalHeaderAnimation,
} from "./SeasonalHeaderAnimation";
import { SeasonalDashboardBanner } from "./SeasonalDashboardBanner";
import { NewYearCountdown } from "./NewYearCountdown";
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
  ["2026-12-18T03:59:59Z", "default"],
  ["2026-12-18T04:00:00Z", "natal"],
  ["2026-12-26T03:59:59Z", "natal"],
  ["2026-12-26T04:00:00Z", "ano-novo"],
  ["2027-01-02T03:59:59Z", "ano-novo"],
  ["2027-01-02T04:00:00Z", "recesso"],
  ["2027-01-07T03:59:59Z", "recesso"],
  ["2027-01-07T04:00:00Z", "default"],
  ["2027-07-25T04:00:00Z", "default"],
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

it.each(["natal", "ano-novo", "recesso"])(
  "mostra data real de Manaus até com o tema %s forçado",
  (tema) => {
    vi.useFakeTimers();
    history.replaceState(null, "", "/?tema=" + tema);
    vi.setSystemTime(new Date("2027-01-01T03:59:59Z"));
    const { container } = render(<SeasonalLoginOverlay />);
    const calendar = () => container.querySelector("time")!;
    expect(calendar().dateTime).toBe("2026-12-31");
    expect(calendar().textContent).toBe("dezembro31");
    act(() => vi.advanceTimersByTime(1500));
    expect(calendar().dateTime).toBe("2027-01-01");
    expect(calendar().textContent).toBe("janeiro01");
    expect(
      container.querySelector("[data-seasonal]")?.getAttribute("data-seasonal"),
    ).toBe(tema);
  },
);

it("atualiza o calendário no mesmo tema ao retornar à aba", () => {
  vi.useFakeTimers();
  vi.stubEnv("NEXT_PUBLIC_SEASONAL_THEME", "");
  vi.setSystemTime(new Date("2026-12-23T15:00:00Z"));
  const { container } = render(<SeasonalLoginOverlay />);
  expect(container.querySelector("time")?.dateTime).toBe("2026-12-23");
  vi.setSystemTime(new Date("2026-12-24T04:01:00Z"));
  fireEvent(document, new Event("visibilitychange"));
  expect(container.querySelector("time")?.dateTime).toBe("2026-12-24");
});

it.each(["natal", "ano-novo", "recesso", "default"])(
  "aplica ?tema=%s apenas na decoração da barra",
  (value) => {
    vi.stubEnv("NEXT_PUBLIC_SEASONAL_THEME", "natal");
    history.replaceState(null, "", "/dashboard?tema=" + value);
    const { container } = render(<SeasonalHeader />);
    if (value === "default") {
      expect(container.childElementCount).toBe(0);
      return;
    }
    const layer = container.querySelector("[data-seasonal-header]");
    expect(layer?.getAttribute("data-seasonal-header")).toBe(value);
    expect(layer?.getAttribute("aria-hidden")).toBe("true");
    expect(layer?.classList.contains("pointer-events-none")).toBe(true);
    expect(layer?.classList.contains("motion-reduce:hidden")).toBe(true);
    expect(layer?.querySelector("button, a, input, [tabindex]")).toBeNull();
    expect(!!layer?.querySelector("svg[viewBox='0 0 100 12']")).toBe(
      value !== "recesso",
    );
    expect(!!layer?.querySelector("svg[viewBox='0 0 70 52']")).toBe(
      value === "natal",
    );
    expect(!!layer?.querySelector("svg[viewBox='0 0 100 24']")).toBe(
      value === "ano-novo",
    );
    expect(!!layer?.querySelector(".lucide-calendar-check")).toBe(
      value === "recesso",
    );
  },
);
it("remove a camada no primeiro instante de 07/01 em Manaus, sem remontar controles", () => {
  vi.stubEnv("NEXT_PUBLIC_SEASONAL_THEME", "");
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2027-01-07T03:59:59Z"));
  const { container } = render(
    <header>
      <SeasonalHeader />
      <button>Sair</button>
    </header>,
  );
  const btn = screen.getByRole("button");
  expect(
    container.querySelector("[data-seasonal-header=recesso]"),
  ).not.toBeNull();
  act(() => vi.advanceTimersByTime(1500));
  expect(container.innerHTML).toBe("<header><button>Sair</button></header>");
  expect(screen.getByRole("button")).toBe(btn);
});
it("permite homologar a barra pelo ambiente mesmo fora das festas", () => {
  vi.stubEnv("NEXT_PUBLIC_SEASONAL_THEME", "ano-novo");
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2027-07-01T09:00:00Z"));
  const view = render(<SeasonalHeader />);
  expect(
    view.container.querySelector("[data-seasonal-header=ano-novo]"),
  ).not.toBeNull();
  view.rerender(<SeasonalHeaderAnimation theme="default" />);
  expect(view.container.innerHTML).toBe("");
});

it("sincroniza login e cabeçalho até a meia-noite de Manaus", () => {
  vi.useFakeTimers();
  vi.stubEnv("NEXT_PUBLIC_SEASONAL_THEME", "");
  vi.setSystemTime(new Date("2027-01-01T03:59:58Z"));
  render(
    <>
      <SeasonalLoginOverlay />
      <NewYearCountdown compact />
    </>,
  );
  expect(screen.getAllByRole("timer").map((el) => el.textContent)).toEqual(
    Array(2).fill("✦ Ano Novo 202700Horas00Min02Seg"),
  );
  act(() => vi.advanceTimersByTime(1000));
  expect(screen.getAllByText("01")).toHaveLength(2);
  act(() => vi.advanceTimersByTime(1000));
  expect(screen.queryByRole("timer")).toBeNull();
});

it.each([
  ["2026-12-25T18:00:00Z", "natal", "Feliz Natal", false],
  ["2026-12-31T18:00:00Z", "ano-novo", "Feliz Ano Novo", true],
  ["2027-01-01T04:00:00Z", "ano-novo", "Feliz Ano Novo", false],
  ["2027-01-04T18:00:00Z", "recesso", "Recesso forense", false],
  ["2027-01-07T04:00:00Z", "default", "", false],
] as const)(
  "aplica o tema da página inicial em %s e mantém os acessos",
  (iso, theme, greeting, timer) => {
    vi.useFakeTimers();
    vi.stubEnv("NEXT_PUBLIC_SEASONAL_THEME", "");
    vi.setSystemTime(new Date(iso));
    const { container } = render(<HomePage />);
    expect(
      container.querySelector("main > section")?.getAttribute("data-seasonal"),
    ).toBe(theme);
    if (greeting) expect(screen.getByText(greeting)).toBeTruthy();
    else expect(container.querySelector("[data-seasonal-header]")).toBeNull();
    expect(Boolean(screen.queryByRole("timer"))).toBe(timer);
    expect(
      screen.getByText("Acessar plataforma").closest("a")?.getAttribute("href"),
    ).toBe("/login");
    expect(
      screen.getByText("Conhecer solução").closest("a")?.getAttribute("href"),
    ).toBe("#modulos");
  },
);
