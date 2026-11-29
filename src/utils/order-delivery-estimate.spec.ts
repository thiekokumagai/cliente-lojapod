import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  getOrderDeliveryEstimate,
  saveOrderDeliveryEstimate,
} from "./order-delivery-estimate";

describe("order-delivery-estimate", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-28T15:00:00.000Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
    localStorage.clear();
  });

  it("salva e recupera a estimativa de entrega por orderId", () => {
    saveOrderDeliveryEstimate("order-mp-1", "30 a 40 minutos");
    expect(getOrderDeliveryEstimate("order-mp-1")).toBe("30 a 40 minutos");
  });

  it("ignora valores vazios ou nulos", () => {
    saveOrderDeliveryEstimate("order-1", "   ");
    saveOrderDeliveryEstimate("order-2", null);
    expect(getOrderDeliveryEstimate("order-1")).toBeNull();
    expect(getOrderDeliveryEstimate("order-2")).toBeNull();
  });

  it("descarta estimativas expiradas após 24 horas", () => {
    saveOrderDeliveryEstimate("order-old", "25 a 35 minutos");
    vi.advanceTimersByTime(24 * 60 * 60 * 1000 + 1000);
    expect(getOrderDeliveryEstimate("order-old")).toBeNull();
  });
});
