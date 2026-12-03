import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import ProductOrderBumpGroup from "./ProductOrderBumpGroup";
import { buildBumpLines } from "@/utils/order-bump-selection";
import type { OrderBumpSuggestion } from "@/services/order-bumps";

vi.mock("@/contexts/CartContext", () => ({ useCart: () => ({ items: [] }) }));

const nic = (id: string, value: string) => ({ option: { id, value, variation: { id: "v-nic", title: "Nicotina" } } });

const juice: OrderBumpSuggestion = {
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
    items: [
      { id: "i35", stock: 2, options: [nic("o35", "35mg")] },
      { id: "i50", stock: 1, options: [nic("o50", "50mg")] },
    ],
  },
};

describe("ProductOrderBumpGroup (tela do produto)", () => {
  it("oferta com variação aparece uma vez por nicotina e o + guarda a variação escolhida", () => {
    const onChange = vi.fn();
    render(<ProductOrderBumpGroup lines={buildBumpLines([juice])} selection={{}} onChange={onChange} />);

    expect(screen.getByText("35mg")).toBeTruthy();
    expect(screen.getByText("50mg")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Adicionar BLVK Mint 30ml (50mg)" }));
    expect(onChange).toHaveBeenCalledWith({ "juice::50mg": 1 });
  });

  it("não deixa passar do estoque da variação", () => {
    render(
      <ProductOrderBumpGroup lines={buildBumpLines([juice])} selection={{ "juice::50mg": 1 }} onChange={vi.fn()} />,
    );
    const add50 = screen.getByRole("button", { name: "Adicionar BLVK Mint 30ml (50mg)" }) as HTMLButtonElement;
    const add35 = screen.getByRole("button", { name: "Adicionar BLVK Mint 30ml (35mg)" }) as HTMLButtonElement;
    expect(add50.disabled).toBe(true);
    expect(add35.disabled).toBe(false);
  });
});
