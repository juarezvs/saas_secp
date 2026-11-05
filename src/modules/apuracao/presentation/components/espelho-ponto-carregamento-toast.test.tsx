// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ComponentProps } from "react";

const mocks = vi.hoisted(() => ({ show: vi.fn(() => "toast"), update: vi.fn(), refresh: vi.fn() }));
vi.mock("@/components/ui", () => ({ toast: { show: mocks.show, update: mocks.update } }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/espelho-ponto", useSearchParams: () => new URLSearchParams("competencia=2026-11"),
  useRouter: () => ({ refresh: mocks.refresh }),
}));
vi.mock("next/link", () => ({ default: "a" }));
import { EspelhoPontoCarregamentoToast } from "./espelho-ponto-carregamento-toast";
type Props = ComponentProps<typeof EspelhoPontoCarregamentoToast>;
const props: Props = { estadoSarh: null, processamento: { status: "PROCESSANDO", erro: null, etapa: "Processando férias" } };

describe("toast das etapas do espelho", () => {
  beforeEach(() => { vi.useFakeTimers(); vi.clearAllMocks(); });
  afterEach(() => { cleanup(); vi.useRealTimers(); });

  it("mostra a etapa SARH enquanto aguarda o recálculo", () => {
    render(<EspelhoPontoCarregamentoToast {...props} />);
    expect([...mocks.show.mock.calls, ...mocks.update.mock.calls].flat())
      .toContainEqual(expect.objectContaining({ description: "Processando férias", title: "Atualizando dados do espelho" }));
    expect(mocks.update).not.toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ variant: "success" }));
  });

  it("atualiza o andamento e anuncia sucesso somente ao concluir o processamento", () => {
    const { rerender } = render(<EspelhoPontoCarregamentoToast {...props} />);
    vi.advanceTimersByTime(2500);
    expect(mocks.refresh).toHaveBeenCalled();
    rerender(<EspelhoPontoCarregamentoToast {...props} processamento={{ status: "ATUALIZADO", erro: null }} />);
    vi.advanceTimersByTime(500);
    expect(mocks.update).toHaveBeenCalledWith("toast", expect.objectContaining({ variant: "success" }));
  });

  it("mostra falha de sincronização sem anunciar sucesso", () => {
    const { rerender } = render(<EspelhoPontoCarregamentoToast {...props} />);
    rerender(<EspelhoPontoCarregamentoToast {...props} processamento={{ status: "FALHA", erro: "SARH indisponível" }} />);
    expect(mocks.update).toHaveBeenCalledWith("toast", expect.objectContaining({ variant: "error", description: "SARH indisponível" }));
    expect(mocks.update).not.toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ variant: "success" }));
  });
});
