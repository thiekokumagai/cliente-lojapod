import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { SeasonalOpeningEffect } from "./SeasonalOpeningEffect";
import { GIFT_OPENING_DURATION_MS, type ActiveSeasonalTheme } from "@/seasonal/seasonal-themes";
import { hasShownOpeningEffect, resetOpeningEffectState } from "@/seasonal/opening-effect-state";

const state = vi.hoisted(() => ({ activeSeasonalTheme: null as unknown }));
vi.mock("@/hooks/useStoreSettings", () => ({
  useStoreSettings: () => ({
    data: { storeName: "Loja", activeSeasonalTheme: state.activeSeasonalTheme },
    dataUpdatedAt: 1, // configurações já vieram da API
  }),
}));
// O desenho real é carregado sob demanda; no teste ele já vem pronto
vi.mock("./GiftOpening", () => ({
  default: ({ message }: { message: string }) => <div data-testid="gift-opening">{message}</div>,
}));
vi.mock("./Fireworks", () => ({
  default: ({ message }: { message: string }) => <div data-testid="fireworks-opening">{message}</div>,
}));

const theme = (openingEffect: "none" | "giftOpen" = "giftOpen"): ActiveSeasonalTheme => ({
  themeId: "christmas",
  endsAt: null,
  decorations: { logoHat: true, hatCorner: "right", hatSize: "md", bannerText: null, openingEffect },
});

const setReducedMotion = (reduce: boolean) => {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: reduce && query.includes("reduce"),
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  })) as unknown as typeof window.matchMedia;
};

describe("Efeito ao abrir a loja: Presente abrindo", () => {
  beforeEach(() => {
    resetOpeningEffectState(); // cada teste = a loja acabou de ser aberta
    setReducedMotion(false);
    state.activeSeasonalTheme = theme();
  });
  afterEach(() => vi.useRealTimers());

  it("aparece ao abrir a loja, com a mensagem do tema", async () => {
    render(<SeasonalOpeningEffect />);
    expect((await screen.findByTestId("gift-opening")).textContent).toBe("Feliz Natal! 🎄");
    expect(hasShownOpeningEffect()).toBe(true);
  });

  it("não se repete ao trocar de tela sem recarregar a loja", async () => {
    const first = render(<SeasonalOpeningEffect />);
    await screen.findByTestId("gift-opening");
    first.unmount();
    render(<SeasonalOpeningEffect />);
    expect(screen.queryByTestId("gift-opening")).toBeNull();
  });

  it("aparece de novo quando a loja é aberta outra vez (recarga, aba nova)", async () => {
    const first = render(<SeasonalOpeningEffect />);
    await screen.findByTestId("gift-opening");
    first.unmount();
    resetOpeningEffectState(); // recarregar a página zera a memória
    render(<SeasonalOpeningEffect />);
    expect(await screen.findByTestId("gift-opening")).toBeTruthy();
  });

  it("Ano Novo com fogos: mostra os fogos com a mensagem do Ano Novo", async () => {
    state.activeSeasonalTheme = {
      themeId: "newYear",
      endsAt: null,
      decorations: { logoHat: true, hatCorner: "right", hatSize: "md", bannerText: null, openingEffect: "fireworks" },
    };
    render(<SeasonalOpeningEffect />);
    expect((await screen.findByTestId("fireworks-opening")).textContent).toBe("Feliz Ano Novo! 🥂");
    expect(screen.queryByTestId("gift-opening")).toBeNull();
  });

  it("um toque em qualquer lugar fecha na hora", async () => {
    render(<SeasonalOpeningEffect />);
    await screen.findByTestId("gift-opening");
    fireEvent.pointerDown(document.body);
    expect(screen.queryByTestId("gift-opening")).toBeNull();
  });

  it("some sozinho em ~2,4 s", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(<SeasonalOpeningEffect />);
    await screen.findByTestId("gift-opening");
    act(() => {
      vi.advanceTimersByTime(GIFT_OPENING_DURATION_MS + 50);
    });
    expect(screen.queryByTestId("gift-opening")).toBeNull();
  });

  it("não aparece com reduzir movimento ligado", () => {
    setReducedMotion(true);
    render(<SeasonalOpeningEffect />);
    expect(screen.queryByTestId("gift-opening")).toBeNull();
    expect(hasShownOpeningEffect()).toBe(false);
  });

  it.each([
    ["efeito nenhum", theme("none")],
    [
      "efeito ausente (API antiga)",
      { themeId: "christmas", endsAt: null, decorations: { logoHat: true, hatCorner: "right", hatSize: "md", bannerText: null } },
    ],
    ["tema desligado", null],
  ])("não aparece com %s", (_label, value) => {
    state.activeSeasonalTheme = value;
    render(<SeasonalOpeningEffect />);
    expect(screen.queryByTestId("gift-opening")).toBeNull();
  });
});
