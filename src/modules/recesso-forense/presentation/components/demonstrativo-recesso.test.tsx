// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import { apurarRecesso } from "../../application/services/apuracao-recesso";
import {
  projetarRecesso,
  turnoAberto,
} from "../../application/services/recesso-ao-vivo";
import { DemonstrativoRecesso } from "./demonstrativo-recesso";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
const data = "2026-12-24";
const inicio = Date.parse(data + "T12:00:00Z");
const hora = 3600000;
const ponto = {
  dataReferencia: new Date(data),
  primeiraEntrada: new Date(inicio),
  saidaIntervalo: null,
  retornoIntervalo: null,
  ultimaSaida: null,
  minutosTrabalhados: 0,
};
function apuracao(escolha = "PECUNIA") {
  return apurarRecesso(
    2026,
    12,
    [
      {
        dataConvocacao: new Date(data),
        minutosPrevistos: 240,
        escolha,
        chefiaId: "j",
        convocacao: { limiteDiarioMinutos: 420, chefiaResponsavelId: "j" },
      },
    ],
    [ponto],
    data,
  );
}
const turno = {
  data,
  inicio,
  acumulado: 0,
  taxa: 10000 / 3600,
  fuso: "America/Manaus",
};
it("avança segundos e reais e para ao registrar saída", () => {
  vi.useFakeTimers();
  vi.setSystemTime(inicio + hora);
  const props = {
    resumo: apuracao(),
    valor: 5000,
    turno,
    agora: Date.now(),
    homologar: false,
  };
  const { rerender } = render(<DemonstrativoRecesso {...props} />);
  expect(screen.getByText("01:00:00")).toBeTruthy();
  expect(screen.getByText(/150,00/)).toBeTruthy();
  act(() => vi.advanceTimersByTime(1000));
  expect(screen.getByText("01:00:01")).toBeTruthy();
  expect(screen.getByText(/150,03/)).toBeTruthy();
  rerender(<DemonstrativoRecesso {...props} turno={null} />);
  expect(screen.queryByText("Ao vivo")).toBeNull();
  expect(props.resumo.valido).toBe(0);
});
it("mantém o limite, exclui folga da pecúnia e encerra na meia-noite local", () => {
  const parcial = projetarRecesso(apuracao(), 5000, turno, inicio + 5 * hora);
  expect(parcial.centavos).toBe(45000);
  expect(parcial.resumo).toMatchObject({ real: 300, valido: 240, excesso: 60 });
  expect(
    projetarRecesso(apuracao("FOLGA"), 5000, turno, inicio + hora).centavos,
  ).toBe(5000);
  expect(
    projetarRecesso(apuracao(), 5000, { ...turno, taxa: null }, inicio + hora)
      .centavos,
  ).toBeNull();
  expect(
    projetarRecesso(apuracao(), 5000, turno, inicio + 16 * hora).segundos,
  ).toBeNull();
  expect(
    projetarRecesso(apuracao(), 5000, turno, inicio + 15 * hora).segundos,
  ).toBe(54000);
});
it("desconta o intervalo, ignora saída final e entrada ausente", () => {
  const pausa = { ...ponto, saidaIntervalo: new Date(inicio + hora) };
  const agora = inicio + 3 * hora;
  const parado = turnoAberto(pausa, agora)!;
  expect(
    projetarRecesso(apuracao(), 0, { ...turno, ...parado }, agora).segundos,
  ).toBe(3600);
  const retorno = turnoAberto(
    { ...pausa, retornoIntervalo: new Date(inicio + 2 * hora) },
    agora,
  )!;
  expect(
    projetarRecesso(apuracao(), 0, { ...turno, ...retorno }, agora).segundos,
  ).toBe(7200);
  expect(
    turnoAberto({ ...ponto, ultimaSaida: new Date(agora) }, agora),
  ).toBeNull();
  expect(turnoAberto({ ...ponto, primeiraEntrada: null }, agora)).toBeNull();
});
