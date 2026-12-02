import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildReferralShareUrl,
  buildReferralWhatsAppText,
  captureReferralCodeFromUrl,
  clearReferralCode,
  computeClientReferralDiscount,
  getStoredReferralCode,
  isMobileShareDevice,
  openReferralWhatsAppShare,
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

  it("detects mobile devices including iOS, Android and iPadOS", () => {
    expect(
      isMobileShareDevice(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15",
        5,
      ),
    ).toBe(true);
    expect(
      isMobileShareDevice("Mozilla/5.0 (Linux; Android 14; Pixel 8)", 5),
    ).toBe(true);
    expect(
      isMobileShareDevice(
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15",
        5,
      ),
    ).toBe(true);
    expect(
      isMobileShareDevice(
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        0,
      ),
    ).toBe(false);
    expect(
      isMobileShareDevice(
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15",
        0,
      ),
    ).toBe(false);
  });

  it("mobile share navigates in same tab to whatsapp:// without calling window.open", () => {
    const navigate = vi.fn();
    const openWindow = vi.fn();
    let scheduledCb: (() => void) | null = null;
    const scheduleFallback = vi.fn((cb: () => void) => {
      scheduledCb = cb;
    });

    openReferralWhatsAppShare("Oi teste!", {
      isMobile: true,
      navigate,
      openWindow,
      getVisibilityState: () => "hidden",
      scheduleFallback,
    });

    expect(openWindow).not.toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledWith("whatsapp://send?text=Oi%20teste!");
    expect(scheduleFallback).toHaveBeenCalledWith(expect.any(Function), 1500);

    // App abriu e a aba ficou oculta: não dispara fallback web
    scheduledCb?.();
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(openWindow).not.toHaveBeenCalled();
  });

  it("mobile share falls back to api.whatsapp.com in same tab if page stays visible", () => {
    const navigate = vi.fn();
    const openWindow = vi.fn();
    let scheduledCb: (() => void) | null = null;

    openReferralWhatsAppShare("Oi teste!", {
      isMobile: true,
      navigate,
      openWindow,
      getVisibilityState: () => "visible",
      scheduleFallback: (cb) => {
        scheduledCb = cb;
      },
    });

    scheduledCb?.();
    expect(openWindow).not.toHaveBeenCalled();
    expect(navigate).toHaveBeenNthCalledWith(
      1,
      "whatsapp://send?text=Oi%20teste!",
    );
    expect(navigate).toHaveBeenNthCalledWith(
      2,
      "https://api.whatsapp.com/send?text=Oi%20teste!",
    );
  });

  it("desktop share opens api.whatsapp.com in a new tab", () => {
    const navigate = vi.fn();
    const openWindow = vi.fn();

    openReferralWhatsAppShare("Oi teste!", {
      isMobile: false,
      navigate,
      openWindow,
    });

    expect(navigate).not.toHaveBeenCalled();
    expect(openWindow).toHaveBeenCalledTimes(1);
    expect(openWindow).toHaveBeenCalledWith(
      "https://api.whatsapp.com/send?text=Oi%20teste!",
      "_blank",
      "noopener,noreferrer",
    );
  });
});
