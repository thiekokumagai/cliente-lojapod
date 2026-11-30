import { beforeEach, describe, expect, it } from "vitest";
import {
  buildReferralShareUrl,
  buildReferralWhatsAppText,
  captureReferralCodeFromUrl,
  clearReferralCode,
  computeClientReferralDiscount,
  getStoredReferralCode,
} from "./referral";

describe("referral utils", () => {
  beforeEach(() => {
    clearReferralCode();
  });

  it("captures and persists ?ref= code from URL", () => {
    const captured = captureReferralCodeFromUrl("?utm_source=ig&ref=amigo123");
    expect(captured).toBe("AMIGO123");
    expect(getStoredReferralCode()).toBe("AMIGO123");
  });

  it("ignores invalid ?ref= codes", () => {
    expect(captureReferralCodeFromUrl("?ref=a")).toBeNull();
    expect(getStoredReferralCode()).toBe("");
  });

  it("computes FIXED and PERCENT referred discounts respecting minOrderValue", () => {
    expect(
      computeClientReferralDiscount(100, {
        referredDiscountType: "FIXED",
        referredDiscountValue: 15,
        minOrderValue: 50,
      }),
    ).toBe(15);

    expect(
      computeClientReferralDiscount(40, {
        referredDiscountType: "FIXED",
        referredDiscountValue: 15,
        minOrderValue: 50,
      }),
    ).toBe(0);

    expect(
      computeClientReferralDiscount(80, {
        referredDiscountType: "PERCENT",
        referredDiscountValue: 10,
        minOrderValue: 0,
      }),
    ).toBe(8);
  });

  it("builds share URL and WhatsApp invite text", () => {
    const url = buildReferralShareUrl("pod99", "https://minhaloja.com.br");
    expect(url).toBe("https://minhaloja.com.br/?ref=POD99");
    const text = buildReferralWhatsAppText({
      code: "pod99",
      shareUrl: url,
      storeName: "Loja Teste",
      program: { referredDiscountType: "PERCENT", referredDiscountValue: 10 },
    });
    expect(text).toContain("Loja Teste");
    expect(text).toContain("10% de desconto");
    expect(text).toContain(url);
  });
});
