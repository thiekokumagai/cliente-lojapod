export const LOYALTY_REDEMPTION_STORAGE_KEY = "podemais-loyalty-redemption";

export interface PersistedLoyaltyReward {
  rewardType: string;
  rewardTitle: string;
}

export interface PersistedLoyaltyRedemption {
  phone: string;
  redeemedReward: PersistedLoyaltyReward;
  loyaltyDiscount: number;
}

export function normalizeLoyaltyPhone(phone?: string | null): string {
  return (phone || "").replace(/\D/g, "");
}

export function savePersistedLoyaltyRedemption(
  phone: string,
  redeemedReward: PersistedLoyaltyReward,
  loyaltyDiscount: number
): void {
  const cleanPhone = normalizeLoyaltyPhone(phone);
  if (cleanPhone.length < 10 || !redeemedReward?.rewardType) return;
  try {
    if (typeof localStorage === "undefined") return;
    const payload: PersistedLoyaltyRedemption = {
      phone: cleanPhone,
      redeemedReward: {
        rewardType: redeemedReward.rewardType,
        rewardTitle: redeemedReward.rewardTitle,
      },
      loyaltyDiscount: Number.isFinite(loyaltyDiscount) && loyaltyDiscount > 0 ? loyaltyDiscount : 0,
    };
    localStorage.setItem(LOYALTY_REDEMPTION_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // ignore storage errors in private mode
  }
}

export function getPersistedLoyaltyRedemptionPhone(): string | null {
  try {
    if (typeof localStorage === "undefined") return null;
    const raw = localStorage.getItem(LOYALTY_REDEMPTION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedLoyaltyRedemption>;
    const savedPhone = normalizeLoyaltyPhone(parsed?.phone);
    return savedPhone.length >= 10 ? savedPhone : null;
  } catch {
    return null;
  }
}

export function loadPersistedLoyaltyRedemption(
  phone: string
): { redeemedReward: PersistedLoyaltyReward; loyaltyDiscount: number } | null {
  const cleanPhone = normalizeLoyaltyPhone(phone);
  if (cleanPhone.length < 10) return null;
  try {
    if (typeof localStorage === "undefined") return null;
    const raw = localStorage.getItem(LOYALTY_REDEMPTION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedLoyaltyRedemption>;
    const savedPhone = normalizeLoyaltyPhone(parsed?.phone);
    if (!savedPhone || savedPhone !== cleanPhone) return null;
    if (!parsed?.redeemedReward?.rewardType || !parsed?.redeemedReward?.rewardTitle) {
      return null;
    }
    const discount = Number(parsed.loyaltyDiscount || 0);
    return {
      redeemedReward: {
        rewardType: parsed.redeemedReward.rewardType,
        rewardTitle: parsed.redeemedReward.rewardTitle,
      },
      loyaltyDiscount: Number.isFinite(discount) && discount > 0 ? discount : 0,
    };
  } catch {
    return null;
  }
}

export function clearPersistedLoyaltyRedemption(): void {
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.removeItem(LOYALTY_REDEMPTION_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors in private mode
  }
}
