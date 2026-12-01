import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { Product } from "@/data/products";

vi.mock("@/services/order-bumps", () => ({ orderBumpsService: { getSuggestions: vi.fn().mockResolvedValue([]) } }));
vi.mock("@/hooks/useStoreSettings", () => ({
  useStoreSettings: () => ({ data: { businessType: "POD", enableStockAlertNotification: true, phone: "" } }),
}));
vi.mock("@/components/FacebookPixel", () => ({ trackEvent: vi.fn(), trackCustomEvent: vi.fn() }));
vi.mock("@/services/analytics", () => ({ syncCartAnalytics: vi.fn() }));
vi.mock("@/components/SiteFooter", () => ({ default: () => null }));
vi.mock("@/components/product/ProductContact", () => ({ default: () => null }));

import ProductDetailsModal from "./ProductDetailsModal";
import { CartProvider, useCart } from "@/contexts/CartContext";

const juice: Product = {
  id: "juice",
  name: "BLVK Bubba Sour Apple 30ml",
  image: "",
  category: "Juices",
  description: "",
  price: 85,
  stock: 17,
  variationGroups: [
    { name: "Nicotina", options: [{ label: "35mg", available: true, stock: 13 }, { label: "50mg", available: true, stock: 4 }] },
  ],
  items: [
    { stock: 13, options: [{ option: { value: "35mg" } }] },
    { stock: 4, options: [{ option: { value: "50mg" } }] },
  ],
};

/** Produto com dois grupos de variação (sabor e nicotina). */
const pod: Product = {
  id: "pod",
  name: "Ignite V80",
  image: "",
  category: "Pods",
  description: "",
  price: 100,
  stock: 20,
  variationGroups: [
    { name: "Sabor", options: [{ label: "Uva", available: true }, { label: "Menta", available: true }] },
    { name: "Nicotina", options: [{ label: "3%", available: true }, { label: "5%", available: true }] },
  ],
  items: [
    { stock: 5, options: [{ option: { value: "Uva" } }, { option: { value: "3%" } }] },
    { stock: 5, options: [{ option: { value: "Uva" } }, { option: { value: "5%" } }] },
    { stock: 5, options: [{ option: { value: "Menta" } }, { option: { value: "3%" } }] },
    { stock: 5, options: [{ option: { value: "Menta" } }, { option: { value: "5%" } }] },
  ],
};

const combo = (component: Product, quantity = 2, variation: string | null = null): Product => ({
  id: "combo-1",
  comboId: "combo-1",
  isCombo: true,
  name: `Combo ${component.name}`,
  image: "",
  images: [],
  category: "Combos",
  description: "",
  price: 160,
  stock: 5,
  comboItems: [
    { productId: component.id, productName: component.name, productPrice: component.price, quantity, variation, componentProduct: component },
  ],
});

function CartProbe() {
  const { items } = useCart();
  return (
    <pre data-testid="cart">
      {JSON.stringify(items.map((i) => ({ qty: i.quantity, vars: (i.comboSelections ?? []).map((s) => s.variation) })))}
    </pre>
  );
}

const cart = () => JSON.parse(screen.getByTestId("cart").textContent || "[]");
const addButton = () => screen.getByRole("button", { name: /^Adicionar/ });

function renderModal(product: Product) {
  return render(
    <MemoryRouter>
      <CartProvider>
        <ProductDetailsModal key={Math.random()} product={product} onClose={() => {}} />
        <CartProbe />
      </CartProvider>
    </MemoryRouter>,
  );
}

describe("ProductDetailsModal (Loja Pod): combo com item que tem variação", () => {
  afterEach(() => {
    cleanup();
    localStorage.clear();
  });

  it("lista a variação e não deixa adicionar sem escolher", () => {
    renderModal(combo(juice));
    expect(screen.getByRole("radio", { name: /35mg/ })).toBeInTheDocument();
    expect(addButton()).toBeDisabled();
    fireEvent.click(addButton());
    expect(cart()).toEqual([]);
  });

  it("adiciona com a variação escolhida", () => {
    renderModal(combo(juice));
    fireEvent.click(screen.getByRole("radio", { name: /50mg/ }));
    fireEvent.click(addButton());
    expect(cart()).toEqual([{ qty: 1, vars: ["50mg"] }]);
  });

  it("item com dois grupos guarda as duas escolhas (a segunda não apaga a primeira)", () => {
    renderModal(combo(pod, 1));
    fireEvent.click(screen.getByRole("radio", { name: /Uva/ }));
    expect(addButton()).toBeDisabled();
    fireEvent.click(screen.getByRole("radio", { name: /5%/ }));
    expect(addButton()).toBeEnabled();
    fireEvent.click(addButton());
    expect(cart()).toEqual([{ qty: 1, vars: ["Uva / 5%"] }]);
  });

  it("quantidade 2 vai para a linha da variação escolhida, sem mexer em outra variação do mesmo combo", () => {
    function Seed() {
      const { addToCart, updateQuantity } = useCart();
      return (
        <>
          <button type="button" onClick={() => addToCart({ product: combo(juice, 1), comboSelections: [{ productId: "juice", variation: "35mg" }] })}>
            seed35
          </button>
          <button type="button" onClick={() => addToCart({ product: combo(juice, 1), comboSelections: [{ productId: "juice", variation: "50mg" }] })}>
            seed50
          </button>
          <button type="button" onClick={() => updateQuantity("combo-1", 3, undefined, undefined, undefined, null, [{ productId: "juice", variation: "50mg" }])}>
            qty50
          </button>
        </>
      );
    }
    render(
      <MemoryRouter>
        <CartProvider>
          <Seed />
          <CartProbe />
        </CartProvider>
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByText("seed35"));
    fireEvent.click(screen.getByText("seed50"));
    fireEvent.click(screen.getByText("qty50"));
    expect(cart()).toEqual([
      { qty: 1, vars: ["35mg"] },
      { qty: 3, vars: ["50mg"] },
    ]);
  });
});
