import { getSubdomain } from "@/services/api";
import type { StoreReferralProgram } from "@/services/referrals";

const CODE_REGEX = /^[A-Z0-9]{3,20}$/;

function getStorageKey(): string {
  const tenant =
    (typeof window !== "undefined" && (getSubdomain() || window.location.host)) ||
    "default";
  return `lojapod_referral_code:${tenant.toLowerCase()}`;
}

export function normalizeReferralCode(raw?: string | null): string {
  return String(raw || "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
}

export function saveReferralCode(raw: string): string | null {
  const code = normalizeReferralCode(raw);
  if (!CODE_REGEX.test(code)) return null;
  try {
    localStorage.setItem(getStorageKey(), code);
  } catch {
    // ignore storage errors
  }
  return code;
}

export function getStoredReferralCode(): string {
  try {
    const val = localStorage.getItem(getStorageKey());
    const code = normalizeReferralCode(val);
    return CODE_REGEX.test(code) ? code : "";
  } catch {
    return "";
  }
}

export function clearReferralCode(): void {
  try {
    localStorage.removeItem(getStorageKey());
  } catch {
    // ignore storage errors
  }
}

export function captureReferralCodeFromUrl(search?: string): string | null {
  if (typeof window === "undefined" && !search) return null;
  const query = search ?? window.location.search;
  if (!query) return null;
  const params = new URLSearchParams(query);
  const raw = params.get("ref");
  if (!raw) return null;
  return saveReferralCode(raw);
}

export function computeClientReferralDiscount(
  itemsTotal: number,
  program?: Pick<
    StoreReferralProgram,
    "referredDiscountType" | "referredDiscountValue" | "minOrderValue"
  > | null,
): number {
  if (!program || itemsTotal <= 0) return 0;
  const minOrder = Math.max(0, Number(program.minOrderValue || 0));
  if (itemsTotal < minOrder) return 0;
  const val = Math.max(0, Number(program.referredDiscountValue || 0));
  if (val <= 0) return 0;

  if (program.referredDiscountType === "PERCENT") {
    const pct = Math.min(100, val);
    return Math.round(Math.min(itemsTotal, (itemsTotal * pct) / 100) * 100) / 100;
  }
  return Math.round(Math.min(itemsTotal, val) * 100) / 100;
}

export function buildReferralShareUrl(code: string, origin?: string): string {
  const base =
    origin ||
    (typeof window !== "undefined" ? window.location.origin : "https://lojapod.com.br");
  return `${base.replace(/\/+$/, "")}/?ref=${encodeURIComponent(normalizeReferralCode(code))}`;
}

export function buildReferralWhatsAppText(input: {
  code: string;
  shareUrl: string;
  storeName?: string | null;
  program?: Pick<
    StoreReferralProgram,
    "referredDiscountType" | "referredDiscountValue"
  > | null;
}): string {
  const store = input.storeName?.trim() || "nossa loja";
  let benefit = "um desconto especial na sua 1ª compra";
  if (input.program && Number(input.program.referredDiscountValue) > 0) {
    if (input.program.referredDiscountType === "PERCENT") {
      benefit = `${Number(input.program.referredDiscountValue)}% de desconto na sua 1ª compra`;
    } else {
      const brl = new Intl.NumberFormat("pt-BR", {
        style: "currency",
        currency: "BRL",
      }).format(Number(input.program.referredDiscountValue));
      benefit = `${brl} de desconto na sua 1ª compra`;
    }
  }
  return `Oi! Te indiquei para comprar na ${store} e ganhar ${benefit}. Peça pelo meu link: ${input.shareUrl} (código ${normalizeReferralCode(input.code)})`;
}

export function isMobileShareDevice(
  userAgent = typeof navigator !== "undefined" ? navigator.userAgent : "",
  maxTouchPoints = typeof navigator !== "undefined" ? navigator.maxTouchPoints : 0,
): boolean {
  if (/Android|iPhone|iPad|iPod/i.test(userAgent)) return true;
  return /Macintosh/i.test(userAgent) && maxTouchPoints > 1;
}

export interface ReferralWhatsAppShareDeps {
  isMobile?: boolean;
  navigate?: (url: string) => void;
  openWindow?: (url: string, target: string, features: string) => unknown;
  getVisibilityState?: () => DocumentVisibilityState;
  scheduleFallback?: (cb: () => void, ms: number) => unknown;
  fallbackDelayMs?: number;
}

/**
 * Abre o compartilhamento do Indique e Ganhe no WhatsApp.
 * No mobile (iOS Safari, Android e navegadores embutidos), evita window.open(..., "_blank"),
 * que deixa uma aba em branco, abrindo whatsapp:// na mesma aba com fallback web na mesma aba.
 */
export function openReferralWhatsAppShare(
  message: string,
  deps: ReferralWhatsAppShareDeps = {},
): void {
  const encoded = encodeURIComponent(message);
  const urlApp = `whatsapp://send?text=${encoded}`;
  const urlWeb = `https://api.whatsapp.com/send?text=${encoded}`;
  const mobile = deps.isMobile ?? isMobileShareDevice();

  if (mobile) {
    const navigate =
      deps.navigate ??
      ((url: string) => {
        window.location.href = url;
      });
    const getVisibilityState =
      deps.getVisibilityState ?? (() => document.visibilityState);
    const scheduleFallback =
      deps.scheduleFallback ??
      ((cb: () => void, ms: number) => window.setTimeout(cb, ms));
    const fallbackDelayMs = deps.fallbackDelayMs ?? 1500;

    navigate(urlApp);
    scheduleFallback(() => {
      if (getVisibilityState() === "visible") {
        navigate(urlWeb);
      }
    }, fallbackDelayMs);
    return;
  }

  const openWindow =
    deps.openWindow ??
    ((url: string, target: string, features: string) =>
      window.open(url, target, features));
  openWindow(urlWeb, "_blank", "noopener,noreferrer");
}
