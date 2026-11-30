import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import LoyaltyRedeemPromptModal from "./LoyaltyRedeemPromptModal";
import { storeLoyaltyService } from "@/services/loyalty";

vi.mock("@/services/loyalty", () => ({
  storeLoyaltyService: {
    getCard: vi.fn(),
  },
}));

describe("LoyaltyRedeemPromptModal", () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.clearAllMocks();
  });

  it("abre modal mesmo sob React.StrictMode, só grava sessionStorage ao interagir e ativa resgate", async () => {
    vi.mocked(storeLoyaltyService.getCard).mockResolvedValue({
      program: {
        isActive: true,
        type: "FREE_PRODUCT",
        stampsRequired: 10,
        rewardText: "1 Pod Grátis",
      } as never,
      card: {
        id: "card-1",
        status: "COMPLETED",
        currentStamps: 11,
        pointsBalance: 0,
        cashbackBalance: 0,
        expiresAt: null,
      } as never,
    });

    const onRedeem = vi.fn();
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    const { rerender } = render(
      <React.StrictMode>
        <QueryClientProvider client={queryClient}>
          <LoyaltyRedeemPromptModal
            customerPhone="(67) 99999-8888"
            isCartOpen={true}
            isFinishModalOpen={false}
            selectedReward={null}
            onRedeem={onRedeem}
          />
        </QueryClientProvider>
      </React.StrictMode>
    );

    expect(await screen.findByText("Você tem um prêmio disponível!")).toBeInTheDocument();
    expect(screen.getByText("1 Pod Grátis")).toBeInTheDocument();
    // Não deve gravar sessionStorage antes de o usuário clicar
    expect(sessionStorage.getItem("loyalty-redeem-prompt-seen:67999998888")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Resgatar neste pedido" }));

    expect(onRedeem).toHaveBeenCalledWith(
      expect.objectContaining({
        rewardType: "FREE_PRODUCT",
        rewardTitle: "1 Pod Grátis",
        discountValue: 0,
      })
    );
    expect(sessionStorage.getItem("loyalty-redeem-prompt-seen:67999998888")).toBe("1");

    // Não deve reabrir na mesma sessão mesmo se selectedReward voltar a null
    rerender(
      <React.StrictMode>
        <QueryClientProvider client={queryClient}>
          <LoyaltyRedeemPromptModal
            customerPhone="(67) 99999-8888"
            isCartOpen={true}
            isFinishModalOpen={false}
            selectedReward={null}
            onRedeem={onRedeem}
          />
        </QueryClientProvider>
      </React.StrictMode>
    );
    expect(screen.queryByText("Você tem um prêmio disponível!")).not.toBeInTheDocument();
  });

  it("grava sessionStorage ao clicar em Agora não e não reabre na mesma sessão", async () => {
    vi.mocked(storeLoyaltyService.getCard).mockResolvedValue({
      program: {
        isActive: true,
        type: "CASHBACK",
        stampsRequired: 10,
        rewardText: "Cashback",
      } as never,
      card: {
        id: "card-2",
        status: "ACTIVE",
        currentStamps: 2,
        pointsBalance: 0,
        cashbackBalance: 15,
        expiresAt: null,
      } as never,
    });

    const onRedeem = vi.fn();
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <React.StrictMode>
        <QueryClientProvider client={queryClient}>
          <LoyaltyRedeemPromptModal
            customerPhone="(67) 98888-7777"
            isCartOpen={true}
            isFinishModalOpen={false}
            selectedReward={null}
            onRedeem={onRedeem}
          />
        </QueryClientProvider>
      </React.StrictMode>
    );

    expect(await screen.findByText("Você tem um prêmio disponível!")).toBeInTheDocument();
    expect(sessionStorage.getItem("loyalty-redeem-prompt-seen:67988887777")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Agora não" }));

    expect(onRedeem).not.toHaveBeenCalled();
    expect(sessionStorage.getItem("loyalty-redeem-prompt-seen:67988887777")).toBe("1");
    expect(screen.queryByText("Você tem um prêmio disponível!")).not.toBeInTheDocument();
  });
});
