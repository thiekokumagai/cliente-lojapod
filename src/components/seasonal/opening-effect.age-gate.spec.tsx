import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { SeasonalOpeningEffect } from "./SeasonalOpeningEffect";
import { AgeGateModal } from "@/components/AgeGateModal";
import { AgeGateProvider } from "@/contexts/AgeGateContext";
import { resetOpeningEffectState } from "@/seasonal/opening-effect-state";

const state = vi.hoisted(() => ({
  ageVerificationEnabled: false,
  dataUpdatedAt: 1,
}));
vi.mock("@/hooks/useStoreSettings", () => ({
  useStoreSettings: () => ({
    data: {
      storeName: "Loja",
      ageVerificationEnabled: state.ageVerificationEnabled,
      activeSeasonalTheme: {
        themeId: "christmas",
        endsAt: null,
        decorations: { logoHat: true, hatCorner: "right", hatSize: "md", bannerText: null, openingEffect: "giftOpen" },
      },
    },
    dataUpdatedAt: state.dataUpdatedAt,
    isError: false,
  }),
}));
vi.mock("./GiftOpening", () => ({
  default: () => <div data-testid="gift-opening" />,
}));

const replace = vi.fn();
const realLocation = window.location;
beforeEach(() => {
  replace.mockClear();
  Object.defineProperty(window, "location", {
    configurable: true,
    value: { ...realLocation, replace },
  });
});
afterEach(() => {
  Object.defineProperty(window, "location", { configurable: true, value: realLocation });
});

const openStore = () =>
  render(
    <AgeGateProvider>
      <AgeGateModal />
      <SeasonalOpeningEffect />
    </AgeGateProvider>,
  );

describe("Efeito ao abrir a loja x pergunta de 18 anos", () => {
  beforeEach(() => {
    resetOpeningEffectState();
    state.ageVerificationEnabled = false;
    state.dataUpdatedAt = 1;
    window.matchMedia = vi.fn().mockReturnValue({ matches: false }) as unknown as typeof window.matchMedia;
  });

  it("opção 18+ desligada: o efeito roda como antes", async () => {
    openStore();
    expect(await screen.findByTestId("gift-opening")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("ligada: com a pergunta aberta o efeito não aparece", async () => {
    state.ageVerificationEnabled = true;
    openStore();
    expect(screen.getByText("Você tem 18 anos ou mais?")).toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByTestId("gift-opening")).toBeNull();
  });

  it("ligada: depois do Sim o efeito aparece", async () => {
    state.ageVerificationEnabled = true;
    openStore();
    fireEvent.click(screen.getByRole("button", { name: "Sim" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(await screen.findByTestId("gift-opening")).toBeInTheDocument();
  });

  it("ligada: Não manda para o Google e o efeito não aparece", async () => {
    state.ageVerificationEnabled = true;
    openStore();
    fireEvent.click(screen.getByRole("button", { name: "Não" }));
    expect(replace).toHaveBeenCalledWith("https://www.google.com");
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByTestId("gift-opening")).toBeNull();
  });

  it("enquanto as configurações não chegaram da API (só cache), o efeito espera", async () => {
    state.dataUpdatedAt = 0; // cache do navegador: pode estar sem a opção 18+ ligada
    const view = openStore();
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByTestId("gift-opening")).toBeNull();

    state.dataUpdatedAt = 1; // resposta da API chegou: opção desligada
    view.rerender(
      <AgeGateProvider>
        <AgeGateModal />
        <SeasonalOpeningEffect />
      </AgeGateProvider>,
    );
    expect(await screen.findByTestId("gift-opening")).toBeInTheDocument();
  });
});
