import { describe, expect, it } from "vitest";
import type { Product } from "@/data/products";
import {
  buildComboSelections,
  getComboKey,
  getComboSelectionSlots,
  isComboChoiceComplete,
  toggleComboOption,
} from "./combo-selection";

const juice: Product = {
  id: "juice",
  name: "BLVK Bubba 30ml",
  image: "",
  category: "Juices",
  description: "",
  price: 85,
  variationGroups: [{ name: "Nicotina", options: [{ label: "35mg", available: true }, { label: "50mg", available: true }] }],
};
const pod: Product = { ...juice, id: "pod", name: "Pod", variationGroups: [] };

const combo = (variation: string | null = null): Product => ({
  id: "combo",
  name: "2x BLVK Bubba",
  image: "",
  category: "Combos",
  description: "",
  price: 160,
  isCombo: true,
  comboItems: [
    { productId: "juice", productName: "BLVK Bubba 30ml", productPrice: 85, quantity: 2, variation, componentProduct: juice },
    { productId: "pod", productName: "Pod", productPrice: 50, quantity: 1, componentProduct: pod },
  ],
});

describe("combo-selection", () => {
  it("pede escolha só do item sem variação fixa cujo produto tem variação", () => {
    const slots = getComboSelectionSlots(combo());
    expect(slots.map((s) => s.key)).toEqual(["juice-0"]);
    expect(getComboSelectionSlots(combo("50mg"))).toEqual([]);
    expect(getComboSelectionSlots(juice)).toEqual([]);
  });

  it("só fica completo depois de escolher, e monta a seleção no formato do pedido", () => {
    const slots = getComboSelectionSlots(combo());
    expect(isComboChoiceComplete(slots, {})).toBe(false);
    expect(buildComboSelections(slots, {})).toEqual([]);

    const choice = toggleComboOption({}, "juice-0", "Nicotina", "35mg");
    expect(isComboChoiceComplete(slots, choice)).toBe(true);
    expect(buildComboSelections(slots, choice)).toEqual([
      { productId: "juice", productName: "BLVK Bubba 30ml", variation: "35mg" },
    ]);
    expect(toggleComboOption(choice, "juice-0", "Nicotina", "35mg")).toEqual({ "juice-0": {} });
  });

  it("chave do carrinho independe da ordem das escolhas", () => {
    const a = [{ productId: "x", variation: "1" }, { productId: "y", variation: "2" }];
    expect(getComboKey({ comboSelections: a })).toBe(getComboKey({ comboSelections: [...a].reverse() }));
    expect(getComboKey({})).toBe("");
  });
});
