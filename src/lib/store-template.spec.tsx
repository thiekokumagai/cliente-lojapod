import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { applyStoreTemplate, isImpactTemplate } from "./store-template";
import FeaturedSection from "@/components/FeaturedSection";

const mockSettings: { templateId?: string; enableStockAlertNotification: boolean } = {
  enableStockAlertNotification: true,
};

vi.mock("@/hooks/useStoreSettings", () => ({
  useStoreSettings: () => ({ data: mockSettings }),
}));

vi.mock("@/contexts/CartContext", () => ({
  useCart: () => ({
    selectedCategory: null,
    selectedCategoryId: null,
    searchTerm: "",
    selectedNicotineStrength: null,
    selectedVariationFilters: [],
    sortOption: "newest",
    items: [],
    addToCart: vi.fn(),
    updateQuantity: vi.fn(),
    removeFromCart: vi.fn(),
  }),
}));

vi.mock("@/hooks/useProducts", () => ({
  useProducts: () => ({
    data: [
      { id: "p1", name: "Produto 1", price: 25, isFeatured: true, image: "/img1.jpg" },
      { id: "p2", name: "Produto 2", price: 30, isFeatured: true, image: "/img2.jpg" },
    ],
  }),
  useCategories: () => ({ data: [] }),
}));

vi.mock("@/hooks/use-mobile", () => ({
  useIsMobile: () => true,
}));

const fontLink = () => document.getElementById("impact-template-font");

afterEach(() => {
  delete document.documentElement.dataset.template;
  fontLink()?.remove();
  mockSettings.templateId = undefined;
});

describe("template Impacto", () => {
  it("reconhece só o id impacto", () => {
    expect(isImpactTemplate("impacto")).toBe(true);
    for (const other of ["classic", "menu-express", "urban", undefined, null]) {
      expect(isImpactTemplate(other)).toBe(false);
    }
  });

  it("marca a página e carrega a fonte Anton só no Impacto", () => {
    applyStoreTemplate("impacto");
    expect(document.documentElement.dataset.template).toBe("impacto");
    expect(fontLink()).not.toBeNull();

    // Chamar de novo (ex.: settings recarregadas) não duplica a fonte
    applyStoreTemplate("impacto");
    expect(document.querySelectorAll("#impact-template-font")).toHaveLength(1);
  });

  it("nos outros templates não baixa a fonte e a marca não ativa o visual Impacto", () => {
    for (const other of ["classic", "menu-express", "urban"]) {
      applyStoreTemplate(other);
      expect(document.documentElement.dataset.template).toBe(other);
      expect(fontLink()).toBeNull();
    }
  });

  it("sem template, a marca é removida (volta ao padrão)", () => {
    applyStoreTemplate("impacto");
    applyStoreTemplate(undefined);
    expect(document.documentElement.dataset.template).toBeUndefined();
  });
});

describe("seções da home por template", () => {
  const renderFeatured = () =>
    render(
      <MemoryRouter>
        <FeaturedSection />
      </MemoryRouter>,
    );

  it.each(["classic", "menu-express", "urban", undefined])(
    "template %s mantém o título de antes, sem a faixa do Impacto",
    (templateId) => {
      mockSettings.templateId = templateId;
      const { container } = renderFeatured();
      const title = screen.getByRole("heading", { name: "Produtos em Destaque" });
      expect(title.className).toContain("font-display");
      expect(container.querySelector(".font-impact")).toBeNull();
    },
  );

  it("template impacto mostra o título na faixa", () => {
    mockSettings.templateId = "impacto";
    renderFeatured();
    const title = screen.getByRole("heading", { name: "Produtos em Destaque" });
    expect(title.className).toContain("font-impact");
    expect(title.className).toContain("uppercase");
  });
});
