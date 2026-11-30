import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useQuery } from "@tanstack/react-query";
import { Gift, X } from "lucide-react";
import { storeLoyaltyService } from "@/services/loyalty";

export interface LoyaltyPromptReward {
  rewardType: string;
  rewardTitle: string;
  discountValue: number;
  couponCode?: string;
  benefitSummary: string;
}

interface LoyaltyRedeemPromptModalProps {
  customerPhone?: string;
  isCartOpen: boolean;
  isFinishModalOpen: boolean;
  selectedReward: { rewardType: string; rewardTitle: string } | null;
  onRedeem: (reward: LoyaltyPromptReward) => void;
}

const formatBRL = (val: number) =>
  new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(val);

function getSessionPromptKey(cleanPhone: string): string {
  return `loyalty-redeem-prompt-seen:${cleanPhone}`;
}

function wasPromptSeen(cleanPhone: string): boolean {
  try {
    return (
      typeof sessionStorage !== "undefined" &&
      sessionStorage.getItem(getSessionPromptKey(cleanPhone)) === "1"
    );
  } catch {
    return false;
  }
}

function markPromptSeen(cleanPhone: string): void {
  try {
    if (typeof sessionStorage !== "undefined") {
      sessionStorage.setItem(getSessionPromptKey(cleanPhone), "1");
    }
  } catch {
    // ignore storage errors in private mode
  }
}

export default function LoyaltyRedeemPromptModal({
  customerPhone,
  isCartOpen,
  isFinishModalOpen,
  selectedReward,
  onRedeem,
}: LoyaltyRedeemPromptModalProps) {
  const [isOpen, setIsOpen] = useState(false);

  const cleanPhone = useMemo(
    () => (customerPhone || "").replace(/\D/g, ""),
    [customerPhone]
  );

  const { data } = useQuery({
    queryKey: ["store-loyalty-card", cleanPhone],
    queryFn: () => storeLoyaltyService.getCard(cleanPhone),
    enabled: isCartOpen && !isFinishModalOpen && cleanPhone.length >= 10,
    staleTime: 0,
    refetchOnMount: "always",
  });

  const availableReward = useMemo<LoyaltyPromptReward | null>(() => {
    const program = data?.program;
    const card = data?.card as (NonNullable<typeof data>["card"] & { canRedeem?: boolean }) | null | undefined;
    if (!program || !program.isActive || !card) return null;

    const isCardExpired =
      card.status === "EXPIRED" ||
      (card.expiresAt && Date.now() > new Date(card.expiresAt).getTime());
    if (isCardExpired || card.status === "REDEEMED") return null;

    const progType = String(program.type || "FREE_PRODUCT");
    if (progType === "PROGRESSIVE_DISCOUNT") return null;

    const maxStamps = Math.max(1, Number(program.stampsRequired || 10));
    const currentStamps = Number(card.currentStamps || 0);
    const isStampProgram =
      progType === "FREE_PRODUCT" ||
      progType === "HYBRID" ||
      progType === "STAMP_CARD" ||
      progType === "MIN_SPEND";
    const isStampsCompleted =
      isStampProgram &&
      (currentStamps >= maxStamps || card.status === "COMPLETED" || card.canRedeem === true);

    if (isStampsCompleted) {
      const rewardText = program.rewardText || "Brinde Fidelidade";
      const discountValue = Number(program.rewardDiscount || 0);
      return {
        rewardType: progType === "HYBRID" ? "FREE_PRODUCT" : progType,
        rewardTitle: rewardText,
        discountValue: Number.isFinite(discountValue) && discountValue > 0 ? discountValue : 0,
        couponCode: program.rewardCouponCode || undefined,
        benefitSummary: rewardText,
      };
    }

    const pointsBalance = Number(card.pointsBalance || 0);
    const minPoints = Math.max(1, Number(program.minPointsToRedeem || 1));
    const pointsMoneyValue =
      Math.round(pointsBalance * Number(program.pointsRedemptionValue || 0.05) * 100) / 100;
    if (
      (progType === "POINTS_DISCOUNT" || progType === "HYBRID") &&
      (pointsBalance >= minPoints || card.canRedeem === true) &&
      pointsMoneyValue > 0
    ) {
      const title = `Desconto de ${formatBRL(pointsMoneyValue)} (${pointsBalance} pontos)`;
      return {
        rewardType: "POINTS_DISCOUNT",
        rewardTitle: title,
        discountValue: pointsMoneyValue,
        benefitSummary: title,
      };
    }

    const cashbackBalance = Math.round(Number(card.cashbackBalance || 0) * 100) / 100;
    if (progType === "CASHBACK" && (cashbackBalance > 0 || card.canRedeem === true) && cashbackBalance > 0) {
      const title = `Cashback de ${formatBRL(cashbackBalance)}`;
      return {
        rewardType: "CASHBACK",
        rewardTitle: title,
        discountValue: cashbackBalance,
        benefitSummary: title,
      };
    }

    if (card.canRedeem === true) {
      const rewardText = program.rewardText || "Brinde Fidelidade";
      return {
        rewardType: progType,
        rewardTitle: rewardText,
        discountValue: Number(program.rewardDiscount || 0) || 0,
        couponCode: program.rewardCouponCode || undefined,
        benefitSummary: rewardText,
      };
    }

    return null;
  }, [data]);

  useEffect(() => {
    if (!isCartOpen || isFinishModalOpen || selectedReward || !availableReward || cleanPhone.length < 10) {
      setIsOpen(false);
      return;
    }

    // Nunca gravar sessionStorage aqui: em React.StrictMode o efeito roda 2x e suprimiria o modal.
    // sessionStorage só é marcado quando o usuário interage (resgatar / agora não / fechar).
    if (wasPromptSeen(cleanPhone)) {
      setIsOpen(false);
      return;
    }

    setIsOpen(true);
  }, [isCartOpen, isFinishModalOpen, selectedReward, availableReward, cleanPhone]);

  if (!isOpen || !availableReward || isFinishModalOpen) return null;

  const handleClose = () => {
    if (cleanPhone.length >= 10) markPromptSeen(cleanPhone);
    setIsOpen(false);
  };

  const handleAccept = () => {
    if (cleanPhone.length >= 10) markPromptSeen(cleanPhone);
    onRedeem(availableReward);
    setIsOpen(false);
  };

  const modalNode = (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="loyalty-redeem-prompt-title"
    >
      <div className="relative w-full max-w-sm rounded-3xl border border-border bg-card p-6 shadow-2xl">
        <button
          type="button"
          onClick={handleClose}
          aria-label="Fechar"
          className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground hover:bg-muted"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex flex-col items-center text-center">
          <div className="mb-3 flex h-12 w-12 min-h-12 min-w-12 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
            <Gift className="h-6 w-6" />
          </div>

          <h3
            id="loyalty-redeem-prompt-title"
            className="text-lg font-bold text-foreground"
          >
            Você tem um prêmio disponível!
          </h3>

          <p className="mt-1.5 text-sm text-muted-foreground">
            Seu Cartão Fidelidade já liberou:
          </p>

          <div className="mt-3 w-full rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-sm font-bold text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
            {availableReward.benefitSummary}
          </div>

          <p className="mt-2.5 text-xs text-muted-foreground">
            Deseja resgatar este benefício neste pedido?
          </p>

          <div className="mt-5 flex w-full flex-col gap-2">
            <button
              type="button"
              onClick={handleAccept}
              className="w-full rounded-2xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white shadow-sm transition-colors hover:bg-emerald-700 active:bg-emerald-800"
            >
              Resgatar neste pedido
            </button>
            <button
              type="button"
              onClick={handleClose}
              className="w-full rounded-2xl border border-border bg-background px-4 py-2.5 text-sm font-semibold text-foreground transition-colors hover:bg-muted"
            >
              Agora não
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  if (typeof document !== "undefined" && document.body) {
    return createPortal(modalNode, document.body);
  }
  return modalNode;
}
