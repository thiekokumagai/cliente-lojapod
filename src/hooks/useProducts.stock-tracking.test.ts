import { describe, expect, it } from "vitest";
import { UNLIMITED_STOCK, transformNewApiProduct } from "@/hooks/useProducts";
import { isProductAtStockLimit, validateCartStockAllocation } from "@/utils/cart-stock";

const variation = {
  id: "pv-1",
  variation: {
    id: "v-1",
    title: "Recheio",
    options: [
      { id: "o-1", value: "Doce de leite" },
      { id: "o-2", value: "Goiabada" },
    ],
  },
};

const baseProduct = {
  id: "p-sonho",
  title: "Sonho",
  categoryId: "c-1",
  price: 6,
  isVisible: true,
  variations: [variation],
  items: [
    { stock: 0, options: [{ option: { value: "Doce de leite" } }] },
    { stock: 0, options: [{ option: { value: "Goiabada" } }] },
  ],
};

describe("catálogo — produto sem controle de estoque", () => {
  it("sem controle: nada esgota e o carrinho não limita a quantidade", () => {
    const product = transformNewApiProduct({ ...baseProduct, stockTracked: false });

    expect(product.stock).toBeGreaterThan(0);
    expect(product.variationGroups?.[0].options.every((o) => o.available)).toBe(true);
    expect(product.items?.every((i) => i.stock === UNLIMITED_STOCK)).toBe(true);

    const cart = [{ product, quantity: 120, selectedVariation: "Goiabada" }];
    expect(isProductAtStockLimit(cart as never, product)).toBe(false);
    expect(validateCartStockAllocation(cart as never)).toBeNull();
  });

  it("com controle (ou API antiga sem o campo): estoque zerado continua esgotado", () => {
    for (const stockTracked of [true, undefined]) {
      const product = transformNewApiProduct({ ...baseProduct, stockTracked });
      expect(product.stock).toBe(0);
      expect(product.variationGroups?.[0].options.some((o) => o.available)).toBe(false);
    }
  });
});
