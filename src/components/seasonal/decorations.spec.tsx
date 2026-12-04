import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { SeasonalLights, SeasonalSnow } from "./SeasonalDecorations";
import type { ActiveSeasonalTheme } from "@/seasonal/seasonal-themes";

const state = vi.hoisted(() => ({ activeSeasonalTheme: null as unknown }));
vi.mock("@/hooks/useStoreSettings", () => ({
  useStoreSettings: () => ({ data: { storeName: "Loja", activeSeasonalTheme: state.activeSeasonalTheme } }),
}));

const theme = (decorations: Partial<ActiveSeasonalTheme["decorations"]>): ActiveSeasonalTheme => ({
  themeId: "christmas",
  endsAt: null,
  decorations: { logoHat: true, hatCorner: "right", hatSize: "md", bannerText: null, ...decorations },
});

const setReducedMotion = (reduce: boolean) => {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: reduce && query.includes("reduce"),
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  })) as unknown as typeof window.matchMedia;
};

describe("Neve e pisca-pisca (Tema sazonal)", () => {
  beforeEach(() => {
    setReducedMotion(false);
    state.activeSeasonalTheme = null;
  });

  it("ligados: mostra a neve (sem receber clique) e a fileira de luzinhas", async () => {
    state.activeSeasonalTheme = theme({ snow: true, lights: true });
    render(
      <>
        <SeasonalLights />
        <SeasonalSnow />
      </>,
    );
    const snow = await screen.findByTestId("seasonal-snow");
    expect(snow.className).toContain("ssn-layer");
    expect(snow.querySelectorAll(".ssn-flake").length).toBeGreaterThan(10);
    const lights = await screen.findByTestId("seasonal-lights");
    expect(lights.querySelectorAll(".sli-bulb").length).toBeGreaterThan(10);
  });

  it("Ano Novo: cai confete dourado (não neve) e não tem pisca-pisca (é só do Natal)", async () => {
    state.activeSeasonalTheme = { ...theme({ snow: true, lights: true }), themeId: "newYear" };
    render(
      <>
        <SeasonalLights />
        <SeasonalSnow />
      </>,
    );
    const particles = await screen.findByTestId("seasonal-snow");
    expect(particles.getAttribute("data-kind")).toBe("confetti");
    expect(particles.className).toContain("ssn-confetti");
    expect(screen.queryByTestId("seasonal-lights")).toBeNull();
  });

  it("só o que foi ligado aparece", async () => {
    state.activeSeasonalTheme = theme({ snow: false, lights: true });
    render(
      <>
        <SeasonalLights />
        <SeasonalSnow />
      </>,
    );
    expect(await screen.findByTestId("seasonal-lights")).toBeTruthy();
    expect(screen.queryByTestId("seasonal-snow")).toBeNull();
  });

  it("com reduzir movimento a neve não aparece (o pisca-pisca fica, sem piscar no CSS)", async () => {
    setReducedMotion(true);
    state.activeSeasonalTheme = theme({ snow: true, lights: true });
    render(
      <>
        <SeasonalLights />
        <SeasonalSnow />
      </>,
    );
    expect(await screen.findByTestId("seasonal-lights")).toBeTruthy();
    expect(screen.queryByTestId("seasonal-snow")).toBeNull();
  });

  it("tema desligado ou API antiga sem os campos: nada aparece", () => {
    state.activeSeasonalTheme = theme({});
    const { unmount } = render(
      <>
        <SeasonalLights />
        <SeasonalSnow />
      </>,
    );
    expect(screen.queryByTestId("seasonal-lights")).toBeNull();
    expect(screen.queryByTestId("seasonal-snow")).toBeNull();
    unmount();

    state.activeSeasonalTheme = null;
    render(<SeasonalSnow />);
    expect(screen.queryByTestId("seasonal-snow")).toBeNull();
  });
});
