import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import CategoriesSection from "./CategoriesSection";

const state = vi.hoisted(() => ({
  settings: { templateId: "classic", defaultProductSort: "category" } as Record<string, unknown>,
  setSelectedCategory: vi.fn(),
}));

vi.mock("@/contexts/CartContext", () => ({
  useCart: () => ({
    selectedCategory: null,
    searchTerm: "",
    setSearchTerm: vi.fn(),
    selectedNicotineStrength: null,
    selectedVariationFilters: [],
    setSelectedCategory: state.setSelectedCategory,
    setSelectedNicotineStrength: vi.fn(),
    sortOption: "category",
  }),
}));

vi.mock("@/hooks/useProducts", () => ({
  useCategories: () => ({
    data: [
      { id: "c1", nome: "Lanches", imagem: "" },
      { id: "c2", nome: "Bebidas", imagem: "" },
    ],
    isLoading: false,
  }),
}));

vi.mock("@/hooks/useStoreSettings", () => ({
  useStoreSettings: () => ({ data: state.settings }),
}));

/** Página de mentira: cabeçalho fixo de 80px e um grupo de produtos por categoria. */
const renderPage = () =>
  render(
    <MemoryRouter>
      <div data-site-header />
      <CategoriesSection />
      <section data-category-group="c1" />
      <section data-category-group="c2" />
    </MemoryRouter>,
  );

const rect = (top: number, bottom = top) => ({ top, bottom, left: 0, right: 0, width: 0, height: bottom - top, x: 0, y: top, toJSON: () => ({}) }) as DOMRect;

describe("CategoriesSection no tema Clássico (menu que acompanha a rolagem)", () => {
  let sectionBottom = 600;

  beforeEach(() => {
    state.settings = { templateId: "classic", defaultProductSort: "category" };
    state.setSelectedCategory.mockReset();
    sectionBottom = 600;
    // jsdom não implementa a rolagem horizontal de elementos (usada para centralizar a pílula)
    HTMLElement.prototype.scrollTo = vi.fn() as unknown as HTMLElement["scrollTo"];
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(function (this: HTMLElement) {
      if (this.hasAttribute("data-site-header")) return 80;
      if (this.getAttribute("data-testid") === "classic-category-sticky-bar") return 48;
      return 0;
    });
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      if (this.id === "categorias") return rect(0, sectionBottom);
      const group = this.getAttribute("data-category-group");
      if (group === "c1") return rect(1000);
      if (group === "c2") return rect(1600);
      return rect(0);
    });
  });
  afterEach(() => vi.restoreAllMocks());

  it("tocar numa categoria rola até o grupo dela, abaixo do cabeçalho e da barra, sem filtrar", () => {
    const scrollTo = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    renderPage();
    const bebidas = screen.getByRole("button", { name: /Bebidas/ });
    fireEvent.click(bebidas);
    expect(scrollTo).toHaveBeenCalledWith({ top: 1600 - 80 - 48, behavior: "smooth" });
    expect(state.setSelectedCategory).not.toHaveBeenCalled();
    expect(bebidas).toHaveAttribute("aria-current", "true");
  });

  it("a barra compacta só aparece depois que os círculos saem da tela", async () => {
    renderPage();
    const bar = screen.getByTestId("classic-category-sticky-bar");
    expect(bar).toHaveAttribute("aria-hidden", "true");
    expect(bar.className).toContain("invisible");

    sectionBottom = 40; // círculos já passaram por baixo do cabeçalho (80px)
    act(() => {
      window.dispatchEvent(new Event("scroll"));
    });
    await waitFor(() => expect(bar).toHaveAttribute("aria-hidden", "false"));
    expect(bar.style.top).toBe("80px");
  });

  it("sem ordenação padrão por categoria, o toque continua filtrando e não há barra compacta", () => {
    state.settings = { templateId: "classic", defaultProductSort: "newest" };
    renderPage();
    fireEvent.click(screen.getByRole("button", { name: /Bebidas/ }));
    expect(state.setSelectedCategory).toHaveBeenCalledWith("Bebidas", "c2");
    expect(screen.queryByTestId("classic-category-sticky-bar")).toBeNull();
  });
});
