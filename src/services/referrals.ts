import { getApiBaseUrl, getApiHeaders } from "./api";

export type ReferralDiscountType = "FIXED" | "PERCENT";

export interface StoreReferralProgram {
  isActive: boolean;
  referredDiscountType: ReferralDiscountType;
  referredDiscountValue: number;
  referrerRewardValue: number;
  minOrderValue: number;
  maxRewardsPerMonth: number;
}

export interface ValidateReferralCodeResponse {
  valid: boolean;
  code?: string;
  reason?: string;
  referredDiscountType?: ReferralDiscountType;
  referredDiscountValue?: number;
  minOrderValue?: number;
}

export interface MyReferralLinkResponse {
  eligible: boolean;
  reason?: string;
  code?: string;
  creditBalance?: number;
  totalReferrals?: number;
  totalEarned?: number;
}

export const storeReferralsService = {
  getProgram: async (): Promise<StoreReferralProgram | null> => {
    try {
      const response = await fetch(`${getApiBaseUrl()}/store/referrals/program`, {
        headers: getApiHeaders(),
      });
      if (!response.ok) return null;
      return response.json();
    } catch {
      return null;
    }
  },

  validateCode: async (
    code: string,
    phone?: string,
  ): Promise<ValidateReferralCodeResponse> => {
    const qs = new URLSearchParams();
    qs.set("code", code.trim().toUpperCase());
    if (phone && phone.replace(/\D/g, "").length >= 10) {
      qs.set("phone", phone.replace(/\D/g, ""));
    }
    const response = await fetch(
      `${getApiBaseUrl()}/store/referrals/validate?${qs.toString()}`,
      { headers: getApiHeaders() },
    );
    if (!response.ok) {
      return { valid: false, reason: "Não foi possível validar o código." };
    }
    return response.json();
  },

  getMyLink: async (phone: string): Promise<MyReferralLinkResponse | null> => {
    const digits = String(phone || "").replace(/\D/g, "");
    if (digits.length < 10) return null;
    try {
      const response = await fetch(`${getApiBaseUrl()}/store/referrals/my-link`, {
        method: "POST",
        headers: {
          ...getApiHeaders(),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ phone: digits }),
      });
      if (!response.ok) return null;
      return response.json();
    } catch {
      return null;
    }
  },
};
