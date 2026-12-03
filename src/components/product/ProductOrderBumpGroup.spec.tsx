import { describe, expect, it, vi } from "vitest";
import type { ReactElement } from "react";
import { fireEvent, render as rtlRender, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import ProductOrderBumpGroup from "./ProductOrderBumpGroup";
import { buildBumpLines } from "@/utils/order-bump-selection";
import { convertSuggestionToProduct } from "@/utils/order-bump-product";
import type { OrderBumpSuggestion } from "@/services/order-bumps";

// O modal de variação da Loja Pod usa react-query
const render = (ui: ReactElement) =>
  rtlRender(<QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>);

vi.mock("@/contexts/CartContext", () => ({
  useCart: () => ({
    items: [],
    addToCart: vi.fn(),
    updateQuantity: vi.fn(),
    removeFromCart: vi.fn(),
    triggerAddedModal: vi.fn(),
  }),
}));

const nic = (id: string, value: string) => ({ option: { id, value, variation: { id: "v-nic", title: "Nicotina" } } });

// A variação "Nicotina" da loja tem 3mg...50mg, mas este juice só tem 35mg e 50mg
const juice = {
  bumpId: "juice",
  sectionTitle: "Peça também",
  product: {
    id: "pj",
    title: "BLVK Mint 30ml",
    price: 80,
    originalPrice: 85,
    hasDiscount: true,
    totalStock: 3,
    hasVariations: true,
    variations: [
      {
        variation: {
          id: "v-nic",
          title: "Nicotina",
          options: ["3mg", "20mg", "35mg", "50mg"].map((value) => ({ value })),
        },
      },
    ],
    items: [
      { id: "i35", stock: 2, options: [nic("o35", "35mg")] },
      { id: "i50", stock: 1, options: [nic("o50", "50mg")] },
    ],
  },
} as unknown as OrderBumpSuggestion;

const seda: OrderBumpSuggestion = {
  bumpId: "seda",
  sectionTitle: "Peça também",
  product: { id: "ps", title: "Seda", price: 10, originalPrice: 10, hasDiscount: false, totalStock: 2, hasVariations: false },
};

describe("convertSuggestionToProduct", () => {
  it("só mostra as opções que o produto tem em estoque, não a variação inteira da loja", () => {
    const product = convertSuggestionToProduct(juice);
    expect(product.variationGroups?.[0].options.map((o) => [o.label, o.stock])).toEqual([
      ["35mg", 2],
      ["50mg", 1],
    ]);
  });
});

describe("ProductOrderBumpGroup (tela do produto, cards como na sacola)", () => {
  it("oferta sem variação: o + soma direto", () => {
    const onChange = vi.fn();
    render(<ProductOrderBumpGroup lines={buildBumpLines([seda])} selection={{}} onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: "Adicionar Seda" }));
    expect(onChange).toHaveBeenCalledWith({ seda: 1 });
  });

  it("oferta com variação: o + abre a escolha só com as nicotinas do produto e guarda a escolhida", () => {
    const onChange = vi.fn();
    render(<ProductOrderBumpGroup lines={buildBumpLines([juice])} selection={{}} onChange={onChange} />);

    fireEvent.click(screen.getByRole("button", { name: "Adicionar BLVK Mint 30ml" }));
    expect(screen.queryByRole("button", { name: "3mg" })).toBeNull();
    expect(screen.queryByRole("button", { name: "20mg" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "50mg" }));
    fireEvent.click(screen.getByRole("button", { name: /Escolher/ }));
    expect(onChange).toHaveBeenCalledWith({ "juice::50mg": 1 });
  });

  it("mostra as nicotinas escolhidas no card; tocar tira uma", () => {
    const onChange = vi.fn();
    render(
      <ProductOrderBumpGroup lines={buildBumpLines([juice])} selection={{ "juice::35mg": 2 }} onChange={onChange} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Tirar um BLVK Mint 30ml (35mg)" }));
    expect(onChange).toHaveBeenCalledWith({ "juice::35mg": 1 });
  });
});
