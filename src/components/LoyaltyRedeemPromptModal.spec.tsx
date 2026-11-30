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

  it("abre modal sob React.StrictMode, ativa resgate e não abre quando selectedReward já está preenchido", async () => {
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

    fireEvent.click(screen.getByRole("button", { name: "Resgatar neste pedido" }));

    expect(onRedeem).toHaveBeenCalledWith(
      expect.objectContaining({
        rewardType: "FREE_PRODUCT",
        rewardTitle: "1 Pod Grátis",
        discountValue: 0,
      })
    );
    expect(screen.queryByText("Você tem um prêmio disponível!")).not.toBeInTheDocument();

    // Fecha e reabre o carrinho com selectedReward já aplicado: não deve reabrir
    rerender(
      <React.StrictMode>
        <QueryClientProvider client={queryClient}>
          <LoyaltyRedeemPromptModal
            customerPhone="(67) 99999-8888"
            isCartOpen={false}
            isFinishModalOpen={false}
            selectedReward={{ rewardType: "FREE_PRODUCT", rewardTitle: "1 Pod Grátis" }}
            onRedeem={onRedeem}
          />
        </QueryClientProvider>
      </React.StrictMode>
    );
    rerender(
      <React.StrictMode>
        <QueryClientProvider client={queryClient}>
          <LoyaltyRedeemPromptModal
            customerPhone="(67) 99999-8888"
            isCartOpen={true}
            isFinishModalOpen={false}
            selectedReward={{ rewardType: "FREE_PRODUCT", rewardTitle: "1 Pod Grátis" }}
            onRedeem={onRedeem}
          />
        </QueryClientProvider>
      </React.StrictMode>
    );
    expect(screen.queryByText("Você tem um prêmio disponível!")).not.toBeInTheDocument();
  });

  it("ao clicar em Agora não mantém fechado enquanto carrinho está aberto, mas reaparece ao fechar e reabrir carrinho com prêmio pendente", async () => {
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

    const { rerender } = render(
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

    fireEvent.click(screen.getByRole("button", { name: "Agora não" }));

    expect(onRedeem).not.toHaveBeenCalled();
    expect(screen.queryByText("Você tem um prêmio disponível!")).not.toBeInTheDocument();

    // Continua fechado enquanto isCartOpen permanece true
    rerender(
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
    expect(screen.queryByText("Você tem um prêmio disponível!")).not.toBeInTheDocument();

    // Fecha o carrinho (isCartOpen = false) e reabre (isCartOpen = true): deve reaparecer
    rerender(
      <React.StrictMode>
        <QueryClientProvider client={queryClient}>
          <LoyaltyRedeemPromptModal
            customerPhone="(67) 98888-7777"
            isCartOpen={false}
            isFinishModalOpen={false}
            selectedReward={null}
            onRedeem={onRedeem}
          />
        </QueryClientProvider>
      </React.StrictMode>
    );
    rerender(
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
  });

  it("mantém pointer-events-auto e permite clique mesmo quando body está com pointer-events: none (Radix Dialog)", async () => {
    document.body.style.pointerEvents = "none";
    vi.mocked(storeLoyaltyService.getCard).mockResolvedValue({
      program: {
        isActive: true,
        type: "FREE_PRODUCT",
        stampsRequired: 10,
        rewardText: "1 Pod Grátis",
      } as never,
      card: {
        id: "card-pe",
        status: "COMPLETED",
        currentStamps: 10,
        pointsBalance: 0,
        cashbackBalance: 0,
        expiresAt: null,
      } as never,
    });

    const onRedeem = vi.fn();
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    try {
      render(
        <React.StrictMode>
          <QueryClientProvider client={queryClient}>
            <LoyaltyRedeemPromptModal
              customerPhone="(67) 99999-1111"
              isCartOpen={true}
              isFinishModalOpen={false}
              isBlockedByOtherModal={false}
              selectedReward={null}
              onRedeem={onRedeem}
            />
          </QueryClientProvider>
        </React.StrictMode>
      );

      const dialog = await screen.findByRole("dialog");
      expect(dialog.className).toContain("pointer-events-auto");

      fireEvent.click(screen.getByRole("button", { name: "Resgatar neste pedido" }));
      expect(onRedeem).toHaveBeenCalledTimes(1);
    } finally {
      document.body.style.pointerEvents = "";
    }
  });

  it("não abre enquanto modal de Loja Fechada está aberto e abre assim que ele fecha", async () => {
    vi.mocked(storeLoyaltyService.getCard).mockResolvedValue({
      program: {
        isActive: true,
        type: "FREE_PRODUCT",
        stampsRequired: 10,
        rewardText: "1 Pod Grátis",
      } as never,
      card: {
        id: "card-closed",
        status: "COMPLETED",
        currentStamps: 10,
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
            customerPhone="(67) 99999-2222"
            isCartOpen={true}
            isFinishModalOpen={false}
            isBlockedByOtherModal={true}
            selectedReward={null}
            onRedeem={onRedeem}
          />
        </QueryClientProvider>
      </React.StrictMode>
    );

    expect(screen.queryByText("Você tem um prêmio disponível!")).not.toBeInTheDocument();

    rerender(
      <React.StrictMode>
        <QueryClientProvider client={queryClient}>
          <LoyaltyRedeemPromptModal
            customerPhone="(67) 99999-2222"
            isCartOpen={true}
            isFinishModalOpen={false}
            isBlockedByOtherModal={false}
            selectedReward={null}
            onRedeem={onRedeem}
          />
        </QueryClientProvider>
      </React.StrictMode>
    );

    expect(await screen.findByText("Você tem um prêmio disponível!")).toBeInTheDocument();
  });
});
