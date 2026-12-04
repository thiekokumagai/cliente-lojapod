import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { LogoWithHat } from "./LogoWithHat";
import { SeasonalTopBanner } from "./SeasonalTopBanner";
import type { ActiveSeasonalTheme } from "@/seasonal/seasonal-themes";

const settingsState = vi.hoisted(() => ({ activeSeasonalTheme: null as unknown }));
vi.mock("@/hooks/useStoreSettings", () => ({
  useStoreSettings: () => ({ data: { storeName: "Loja", activeSeasonalTheme: settingsState.activeSeasonalTheme } }),
}));

const christmas = (decorations: Partial<ActiveSeasonalTheme["decorations"]> = {}): ActiveSeasonalTheme => ({
  themeId: "christmas",
  endsAt: null,
  decorations: { logoHat: true, hatCorner: "right", hatSize: "md", bannerText: "🎄 Feliz Natal!", ...decorations },
});

const renderLogo = () =>
  render(
    <LogoWithHat>
      <img src="/logo.png" alt="Logo da loja" />
    </LogoWithHat>,
  );

describe("Tema sazonal na loja (Loja Pod)", () => {
  beforeEach(() => {
    settingsState.activeSeasonalTheme = null;
  });

  it("sem tema ativo: só a logo, sem gorro nem faixa", () => {
    renderLogo();
    render(<SeasonalTopBanner />);
    expect(screen.getByAltText("Logo da loja")).toBeTruthy();
    expect(screen.queryByTestId("logo-with-hat")).toBeNull();
    expect(screen.queryByTestId("seasonal-top-banner")).toBeNull();
  });

  it("Natal ativo: gorro no canto e tamanho escolhidos", async () => {
    settingsState.activeSeasonalTheme = christmas({ hatCorner: "left", hatSize: "lg" });
    renderLogo();
    const hat = await screen.findByTestId("seasonal-hat");
    expect(hat.getAttribute("data-corner")).toBe("left");
    expect(hat.getAttribute("data-size")).toBe("lg");
    expect((hat as unknown as SVGElement).style.left).not.toBe("");
  });

  it("Ano Novo: duas taças brindando na logo (no lugar do gorro) e faixa azul-escura com texto dourado", async () => {
    settingsState.activeSeasonalTheme = { ...christmas({ bannerText: "🥂 Feliz Ano Novo!" }), themeId: "newYear" };
    renderLogo();
    render(<SeasonalTopBanner />);
    const hat = await screen.findByTestId("seasonal-hat");
    // duas taças (cada uma com sua base) e nenhuma aba branca de gorro
    expect(hat.querySelectorAll("ellipse")).toHaveLength(2);
    expect(hat.querySelector('rect[rx="10"]')).toBeNull();
    const banner = screen.getByTestId("seasonal-top-banner");
    expect(banner.textContent).toBe("🥂 Feliz Ano Novo!");
    expect(banner.style.background).toContain("15, 23, 42");
  });

  it("gorro desligado no tema: só a logo", () => {
    settingsState.activeSeasonalTheme = christmas({ logoHat: false });
    renderLogo();
    expect(screen.queryByTestId("logo-with-hat")).toBeNull();
  });

  it("faixa do topo mostra o texto do tema; sem texto, não aparece", () => {
    settingsState.activeSeasonalTheme = christmas();
    const { unmount } = render(<SeasonalTopBanner />);
    expect(screen.getByTestId("seasonal-top-banner").textContent).toBe("🎄 Feliz Natal!");
    unmount();

    settingsState.activeSeasonalTheme = christmas({ bannerText: null });
    render(<SeasonalTopBanner />);
    expect(screen.queryByTestId("seasonal-top-banner")).toBeNull();
  });

  it("tema que este front não conhece é ignorado", () => {
    settingsState.activeSeasonalTheme = { ...christmas(), themeId: "carnaval" };
    renderLogo();
    render(<SeasonalTopBanner />);
    expect(screen.queryByTestId("logo-with-hat")).toBeNull();
    expect(screen.queryByTestId("seasonal-top-banner")).toBeNull();
  });
});
