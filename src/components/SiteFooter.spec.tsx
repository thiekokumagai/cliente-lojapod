import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import SiteFooter from "./SiteFooter";

let mockSettings: Record<string, unknown> = {};

vi.mock("@/hooks/useStoreSettings", () => ({
  useStoreSettings: () => ({ data: mockSettings }),
}));

vi.mock("@/hooks/useBusinessStatus", () => ({
  useBusinessStatus: () => ({
    isOpen: true,
    todayRules: null,
    todayWeekdayName: "Segunda-feira",
  }),
  getTodayWeekdayName: () => "Segunda-feira",
}));

const mpActive = {
  enabled: true,
  acceptPix: true,
  acceptCreditCard: true,
  publicKey: "APP_USR-test-public-key",
  maxInstallments: 6,
};

function renderFooter() {
  return render(
    <MemoryRouter>
      <SiteFooter />
    </MemoryRouter>,
  );
}

describe("SiteFooter: Formas de pagamento aceitas", () => {
  beforeEach(() => {
    mockSettings = {
      storeName: "Loja Pod Demo",
      pixEnabled: false,
      payOnDeliveryCash: false,
      payOnDeliveryCardCredit: false,
      payOnDeliveryCardDebit: false,
      payOnDeliveryMealVoucher: false,
      payOnDeliveryFoodVoucher: false,
      paymentGateways: {},
    };
  });

  afterEach(() => {
    cleanup();
  });

  it("exibe Pix (Online) junto com Crédito (Online) quando Mercado Pago aceita Pix e Cartão mesmo com pixEnabled=false", () => {
    mockSettings = {
      ...mockSettings,
      pixEnabled: false,
      paymentGateways: { mercadopago: mpActive },
    };

    renderFooter();

    // SiteFooter renderiza o bloco 2 vezes (mobile e desktop)
    expect(screen.getAllByText("Crédito (Online)")).toHaveLength(2);
    expect(screen.getAllByText("Pix (Online)")).toHaveLength(2);
    expect(screen.queryByText("Consulte as opções no checkout")).not.toBeInTheDocument();
  });

  it("exibe apenas Pix (Online) quando somente o Pix do Mercado Pago está ativo", () => {
    mockSettings = {
      ...mockSettings,
      pixEnabled: false,
      paymentGateways: {
        mercadopago: { ...mpActive, acceptCreditCard: false, acceptPix: true },
      },
    };

    renderFooter();

    expect(screen.getAllByText("Pix (Online)")).toHaveLength(2);
    expect(screen.queryByText("Crédito (Online)")).not.toBeInTheDocument();
  });

  it("não duplica o item de Pix quando pixEnabled=true e Mercado Pago Pix também está ativo", () => {
    mockSettings = {
      ...mockSettings,
      pixEnabled: true,
      paymentGateways: { mercadopago: mpActive },
    };

    renderFooter();

    expect(screen.getAllByText("Pix (Online)")).toHaveLength(2);
    expect(screen.queryByText(/^Pix$/)).not.toBeInTheDocument();
  });

  it("mantém o rótulo 'Pix' quando apenas o Pix manual (pixEnabled=true) está ativo", () => {
    mockSettings = {
      ...mockSettings,
      pixEnabled: true,
      paymentGateways: {
        mercadopago: { ...mpActive, acceptPix: false },
      },
    };

    renderFooter();

    expect(screen.getAllByText(/^Pix$/)).toHaveLength(2);
    expect(screen.queryByText("Pix (Online)")).not.toBeInTheDocument();
  });

  it("mantém 'Pix' (não online) quando pixOnTerminal=true tem prioridade sobre o Pix do Mercado Pago", () => {
    mockSettings = {
      ...mockSettings,
      pixEnabled: true,
      paymentGateways: {
        pixOnTerminal: true,
        mercadopago: mpActive,
      },
    };

    renderFooter();

    expect(screen.getAllByText(/^Pix$/)).toHaveLength(2);
    expect(screen.queryByText("Pix (Online)")).not.toBeInTheDocument();
  });

  it("não exibe Pix quando nem pixEnabled nem Mercado Pago Pix estão ativos", () => {
    mockSettings = {
      ...mockSettings,
      pixEnabled: false,
      paymentGateways: {
        mercadopago: { ...mpActive, acceptPix: false },
      },
    };

    renderFooter();

    expect(screen.getAllByText("Crédito (Online)")).toHaveLength(2);
    expect(screen.queryByText(/Pix/i)).not.toBeInTheDocument();
  });
});
