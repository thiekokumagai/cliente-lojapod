import { describe, expect, it } from "vitest";
import { formatLoyaltyWhatsAppLines } from "./loyalty-status-lines";

describe("formatLoyaltyWhatsAppLines (comprovante do WhatsApp)", () => {
  it("sem programa ativo não gera linha", () => {
    expect(formatLoyaltyWhatsAppLines(null)).toEqual([]);
    expect(formatLoyaltyWhatsAppLines(undefined)).toEqual([]);
  });

  it("selos: saldo e quanto o pedido rende ao pagar", () => {
    expect(
      formatLoyaltyWhatsAppLines({
        programType: "FREE_PRODUCT",
        status: "ACTIVE",
        currentStamps: 3,
        stampsRequired: 10,
        pendingStamps: 1,
      }),
    ).toEqual(["Cartão fidelidade: Selos 3/10 (faltam 7)", "Ao pagar: +1 selo (fica 4/10)"]);
  });

  it("pedido pago usa 'Este pedido'; pedido que não pontua mostra só o saldo", () => {
    expect(
      formatLoyaltyWhatsAppLines(
        { programType: "POINTS_DISCOUNT", status: "ACTIVE", pointsBalance: 120, pendingPoints: 35 },
        { paymentStatus: "PAID" },
      ),
    ).toEqual(["Cartão fidelidade: 120 pts", "Este pedido: +35 pts (fica 155 pts)"]);
    expect(
      formatLoyaltyWhatsAppLines({ programType: "CASHBACK", status: "ACTIVE", cashbackBalance: 10 }),
    ).toEqual(["Cartão fidelidade: Cashback R$ 10,00"]);
  });

  it("cliente novo", () => {
    expect(
      formatLoyaltyWhatsAppLines({ programType: "FREE_PRODUCT", status: "NEW", stampsRequired: 10, pendingStamps: 1 }),
    ).toEqual(["Cartão fidelidade: Cliente novo no programa", "Ao pagar: +1 selo (fica 1/10)"]);
  });
});
