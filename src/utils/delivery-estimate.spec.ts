import { describe, expect, it } from "vitest";
import {
  DEFAULT_DELIVERY_ESTIMATE,
  GOOGLE_DELIVERY_ESTIMATE,
  formatDeliveryEstimate,
  normalizeDeliveryEstimate,
} from "./delivery-estimate";

describe("normalizeDeliveryEstimate", () => {
  it.each([
    ["ausente", undefined],
    ["null", null],
    ["modo desconhecido", { mode: "OUTRO", min: 10, max: 20 }],
    ["ADD sem min", { mode: "ADD", max: 20 }],
    ["sem max", { mode: "FIXED", min: 10 }],
    ["max menor que min", { mode: "ADD", min: 30, max: 20 }],
    ["negativo", { mode: "ADD", min: -5, max: 20 }],
    ["acima de 240", { mode: "FIXED", max: 300 }],
    ["fracionado", { mode: "FIXED", max: 59.5 }],
    ["texto", { mode: "FIXED", max: "abc" }],
    ["FIXED com max 0", { mode: "FIXED", max: 0 }],
  ])("volta para o padrão (somar 15 a 25) quando %s", (_label, raw) => {
    expect(normalizeDeliveryEstimate(raw)).toEqual(DEFAULT_DELIVERY_ESTIMATE);
  });

  it("aceita os dois modos, inclusive números vindos como texto", () => {
    expect(normalizeDeliveryEstimate({ mode: "ADD", min: "20", max: "30" })).toEqual({ mode: "ADD", min: 20, max: 30 });
    expect(normalizeDeliveryEstimate({ mode: "FIXED", min: null, max: 60 })).toEqual({ mode: "FIXED", min: null, max: 60 });
    expect(normalizeDeliveryEstimate({ mode: "FIXED", min: "", max: 60 })).toEqual({ mode: "FIXED", min: null, max: 60 });
  });
});

describe("formatDeliveryEstimate", () => {
  it("padrão é igual ao de antes: rota de 12 min vira 30 a 40 minutos", () => {
    expect(formatDeliveryEstimate(DEFAULT_DELIVERY_ESTIMATE, 12)).toBe("30 a 40 minutos");
  });

  it("somar 20 a 30 com rota de 12 min vira 35 a 45 minutos", () => {
    expect(formatDeliveryEstimate({ mode: "ADD", min: 20, max: 30 }, 12)).toBe("35 a 45 minutos");
  });

  it("somar sem tempo de rota não estima", () => {
    expect(formatDeliveryEstimate(DEFAULT_DELIVERY_ESTIMATE, 0)).toBeNull();
    expect(formatDeliveryEstimate(DEFAULT_DELIVERY_ESTIMATE, null)).toBeNull();
  });

  it("fixar ignora a rota", () => {
    expect(formatDeliveryEstimate({ mode: "FIXED", min: null, max: 60 }, 5)).toBe("até 60 minutos");
    expect(formatDeliveryEstimate({ mode: "FIXED", min: null, max: 60 }, 90)).toBe("até 60 minutos");
    expect(formatDeliveryEstimate({ mode: "FIXED", min: 0, max: 60 })).toBe("até 60 minutos");
    expect(formatDeliveryEstimate({ mode: "FIXED", min: 50, max: 60 })).toBe("50 a 60 minutos");
    expect(formatDeliveryEstimate({ mode: "FIXED", min: 60, max: 60 })).toBe("60 minutos");
  });
});

describe("modo Tempo do Google Maps (GOOGLE)", () => {
  it("aceita só o modo, sem campos, e ignora min/max salvos", () => {
    expect(normalizeDeliveryEstimate({ mode: "GOOGLE" })).toEqual(GOOGLE_DELIVERY_ESTIMATE);
    expect(normalizeDeliveryEstimate({ mode: "GOOGLE", min: 999, max: -1 })).toEqual(GOOGLE_DELIVERY_ESTIMATE);
  });

  it("mostra o tempo do Google sem somar nem arredondar", () => {
    expect(formatDeliveryEstimate(GOOGLE_DELIVERY_ESTIMATE, 12)).toBe("12 minutos");
    expect(formatDeliveryEstimate(GOOGLE_DELIVERY_ESTIMATE, 1)).toBe("1 minuto");
    expect(formatDeliveryEstimate(GOOGLE_DELIVERY_ESTIMATE, 0)).toBeNull();
  });
});
