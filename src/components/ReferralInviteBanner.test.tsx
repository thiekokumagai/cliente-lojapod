import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import ReferralInviteBanner, { getReferralHeadline, getReferredBenefit } from "./ReferralInviteBanner";
import { storeReferralsService, type StoreReferralProgram } from "@/services/referrals";
import * as referralUtils from "@/utils/referral";

const settingsMock = vi.hoisted(() => ({ data: { storeName: "Loja Teste" } as Record<string, unknown> }));
vi.mock("@/hooks/useStoreSettings", () => ({
  useStoreSettings: () => settingsMock,
}));

const program: StoreReferralProgram = {
  isActive: true,
  referredDiscountType: "FIXED",
  referredDiscountValue: 10,
  referrerRewardValue: 15,
  minOrderValue: 0,
  maxRewardsPerMonth: 20,
};

const renderBanner = (prog: StoreReferralProgram | null) => {
  vi.spyOn(storeReferralsService, "getProgram").mockResolvedValue(prog);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ReferralInviteBanner />
    </QueryClientProvider>,
  );
};

describe("ReferralInviteBanner", () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.restoreAllMocks());

  it("não aparece com o programa desligado", async () => {
    const { container } = renderBanner({ ...program, isActive: false });
    await new Promise((r) => setTimeout(r, 0));
    expect(container).toBeEmptyDOMElement();
  });

  it("não aparece quando a API falha", async () => {
    const { container } = renderBanner(null);
    await new Promise((r) => setTimeout(r, 0));
    expect(container).toBeEmptyDOMElement();
  });

  it("mostra a faixa com o que o cliente ganha", async () => {
    renderBanner(program);
    expect(await screen.findByRole("button", { name: "Indique e Ganhe" })).toBeInTheDocument();
    expect(screen.getByText("Ganhe R$ 15,00 por amigo indicado")).toBeInTheDocument();
  });

  it("ícone na cor da loja fica legível com cor clara ou escura", async () => {
    settingsMock.data = { storeName: "Loja Teste", primaryColor: "#fde047" };
    const { unmount } = renderBanner(program);
    let circle = (await screen.findByRole("button", { name: "Indique e Ganhe" })).querySelector("span[style]") as HTMLElement;
    expect(circle.style.color).toBe("rgb(15, 23, 42)");
    unmount();

    settingsMock.data = { storeName: "Loja Teste", primaryColor: "#1e3a8a" };
    renderBanner(program);
    circle = (await screen.findByRole("button", { name: "Indique e Ganhe" })).querySelector("span[style]") as HTMLElement;
    expect(circle.style.color).toBe("rgb(255, 255, 255)");
    settingsMock.data = { storeName: "Loja Teste" };
  });

  it("busca o link sozinho quando o telefone fica completo, sem botão", async () => {
    const getMyLink = vi
      .spyOn(storeReferralsService, "getMyLink")
      .mockResolvedValue({ eligible: true, code: "ABC123", creditBalance: 0 });
    const share = vi.spyOn(referralUtils, "openReferralWhatsAppShare").mockImplementation(() => {});

    renderBanner(program);
    fireEvent.click(await screen.findByRole("button", { name: "Indique e Ganhe" }));
    expect(getMyLink).not.toHaveBeenCalled();

    fireEvent.change(await screen.findByLabelText("Seu WhatsApp"), { target: { value: "11977776666" } });

    expect(await screen.findByText("ABC123")).toBeInTheDocument();
    expect(getMyLink).toHaveBeenCalledWith("(11) 97777-6666");
    expect(screen.getByText(/\?ref=ABC123$/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Copiar/ })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /WhatsApp/ }));
    expect(share).toHaveBeenCalledWith(expect.stringContaining("ABC123"));
    expect(share).toHaveBeenCalledWith(expect.stringContaining("Loja Teste"));
  });

  it("telefone incompleto não busca o link e não há botão para isso", async () => {
    const getMyLink = vi.spyOn(storeReferralsService, "getMyLink");
    renderBanner(program);
    fireEvent.click(await screen.findByRole("button", { name: "Indique e Ganhe" }));
    fireEvent.change(await screen.findByLabelText("Seu WhatsApp"), { target: { value: "11977" } });
    await new Promise((r) => setTimeout(r, 600));
    expect(getMyLink).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: /Ver meu link/ })).not.toBeInTheDocument();
  });

  it("com telefone do checkout salvo, já mostra o link ao abrir", async () => {
    localStorage.setItem("podemais-checkout-phone", "(11) 98888-7777");
    const getMyLink = vi
      .spyOn(storeReferralsService, "getMyLink")
      .mockResolvedValue({ eligible: true, code: "XYZ999", creditBalance: 12 });

    renderBanner(program);
    fireEvent.click(await screen.findByRole("button", { name: "Indique e Ganhe" }));

    expect(await screen.findByText("XYZ999")).toBeInTheDocument();
    expect(screen.getByLabelText("Seu WhatsApp")).toHaveValue("(11) 98888-7777");
    expect(getMyLink).toHaveBeenCalledWith("(11) 98888-7777");
    expect(screen.getByText("Seu saldo: R$ 12,00")).toBeInTheDocument();
  });

  it("cliente sem pedido vê o motivo em vez do link", async () => {
    vi.spyOn(storeReferralsService, "getMyLink").mockResolvedValue({
      eligible: false,
      reason: "Faça uma compra para liberar seu link.",
    });
    renderBanner(program);
    fireEvent.click(await screen.findByRole("button", { name: "Indique e Ganhe" }));
    fireEvent.change(await screen.findByLabelText("Seu WhatsApp"), { target: { value: "11977776666" } });
    expect(await screen.findByText("Faça uma compra para liberar seu link.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /WhatsApp/ })).not.toBeInTheDocument();
  });
});

describe("textos do Indique e Ganhe", () => {
  it("sem recompensa em dinheiro usa texto genérico", () => {
    expect(getReferralHeadline({ referrerRewardValue: 0 })).toBe("Indique amigos e ganhe");
  });

  it("descreve o desconto do amigo em % ou R$", () => {
    expect(getReferredBenefit({ referredDiscountType: "PERCENT", referredDiscountValue: 10 })).toBe(
      "seu amigo ganha 10% de desconto na 1ª compra",
    );
    expect(getReferredBenefit({ referredDiscountType: "FIXED", referredDiscountValue: 5 }).replace(/\s/g, " ")).toBe(
      "seu amigo ganha R$ 5,00 de desconto na 1ª compra",
    );
    expect(getReferredBenefit({ referredDiscountType: "FIXED", referredDiscountValue: 0 })).toBe("");
  });
});
