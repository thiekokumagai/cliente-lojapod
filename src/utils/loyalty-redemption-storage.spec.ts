import { describe, it, expect, beforeEach } from "vitest";
import {
  LOYALTY_REDEMPTION_STORAGE_KEY,
  savePersistedLoyaltyRedemption,
  loadPersistedLoyaltyRedemption,
  getPersistedLoyaltyRedemptionPhone,
  clearPersistedLoyaltyRedemption,
} from "./loyalty-redemption-storage";

describe("loyalty-redemption-storage", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("salva e restaura resgate de fidelidade quando o telefone limpo coincide", () => {
    savePersistedLoyaltyRedemption(
      "(67) 99999-8888",
      { rewardType: "FREE_PRODUCT", rewardTitle: "Ganhe 1 Produto" },
      0
    );

    expect(getPersistedLoyaltyRedemptionPhone()).toBe("67999998888");
    expect(loadPersistedLoyaltyRedemption("67999998888")).toEqual({
      redeemedReward: { rewardType: "FREE_PRODUCT", rewardTitle: "Ganhe 1 Produto" },
      loyaltyDiscount: 0,
    });
  });

  it("ignora resgate salvo quando o telefone é diferente", () => {
    savePersistedLoyaltyRedemption(
      "(67) 99999-8888",
      { rewardType: "CASHBACK", rewardTitle: "Cashback R$ 15,00" },
      15
    );

    expect(loadPersistedLoyaltyRedemption("(67) 91111-2222")).toBeNull();
  });

  it("limpa a persistência ao cancelar resgate ou concluir pedido", () => {
    savePersistedLoyaltyRedemption(
      "(67) 99999-8888",
      { rewardType: "POINTS_DISCOUNT", rewardTitle: "Desconto 100 pontos" },
      10
    );
    expect(localStorage.getItem(LOYALTY_REDEMPTION_STORAGE_KEY)).not.toBeNull();

    clearPersistedLoyaltyRedemption();

    expect(localStorage.getItem(LOYALTY_REDEMPTION_STORAGE_KEY)).toBeNull();
    expect(loadPersistedLoyaltyRedemption("(67) 99999-8888")).toBeNull();
  });
});
