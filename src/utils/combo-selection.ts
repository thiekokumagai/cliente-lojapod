import type {
  ComboComponentSelection,
  ComboItemComponent,
  Product,
  ProductVariationGroup,
} from "@/data/products";

/** Chave que identifica a linha do combo no carrinho pelas escolhas feitas (ordem não importa). */
export const getComboKey = (ci: { comboSelections?: ComboComponentSelection[] }) => {
  if (!ci.comboSelections || ci.comboSelections.length === 0) return "";
  return ci.comboSelections
    .map((s) => `${s.productId}:${s.productItemId || s.variation || ""}`)
    .sort()
    .join("|");
};

/** Item do combo que o cliente precisa escolher a variação (não tem variação fixa no combo). */
export interface ComboSelectionSlot {
  key: string;
  item: ComboItemComponent;
  groups: ProductVariationGroup[];
}

/** Escolhas do cliente: por item do combo (key), a opção escolhida em cada grupo de variação. */
export type ComboChoice = Record<string, Record<string, string>>;

export function getComponentVariationGroups(item: ComboItemComponent): ProductVariationGroup[] {
  const cp = item.componentProduct;
  if (cp?.variationGroups && cp.variationGroups.length > 0) return cp.variationGroups;
  return cp?.variationGroup ? [cp.variationGroup] : [];
}

/**
 * Mesma regra do card da listagem (useComboVariationFlow): o item pede escolha quando
 * não tem variação fixa no combo e o produto dele tem grupos de variação.
 */
export function getComboSelectionSlots(product?: Product | null): ComboSelectionSlot[] {
  if (!product?.isCombo || !product.comboItems) return [];
  return product.comboItems.flatMap((item, idx) => {
    if (item.variation) return [];
    const groups = getComponentVariationGroups(item);
    if (groups.length === 0) return [];
    return [{ key: `${item.productId}-${idx}`, item, groups }];
  });
}

/** Variação do item no mesmo formato do produto avulso ("A / B"), ou undefined se faltar grupo. */
export function getSlotVariation(slot: ComboSelectionSlot, choice: ComboChoice): string | undefined {
  const picked = choice[slot.key] || {};
  const parts = slot.groups.map((g) => picked[g.name]);
  if (parts.some((p) => !p)) return undefined;
  return parts.join(" / ");
}

export function isComboChoiceComplete(slots: ComboSelectionSlot[], choice: ComboChoice): boolean {
  return slots.every((slot) => !!getSlotVariation(slot, choice));
}

/** Escolhas no formato do carrinho/pedido. Vazio enquanto a escolha estiver incompleta. */
export function buildComboSelections(
  slots: ComboSelectionSlot[],
  choice: ComboChoice,
): ComboComponentSelection[] {
  if (!isComboChoiceComplete(slots, choice)) return [];
  return slots.map((slot) => ({
    productId: slot.item.productId,
    productName: slot.item.productName,
    variation: getSlotVariation(slot, choice),
  }));
}

/** Marca/desmarca uma opção de um grupo de um item do combo. */
export function toggleComboOption(
  choice: ComboChoice,
  slotKey: string,
  groupName: string,
  optionLabel: string,
): ComboChoice {
  const current = { ...(choice[slotKey] || {}) };
  if (current[groupName] === optionLabel) {
    delete current[groupName];
  } else {
    current[groupName] = optionLabel;
  }
  return { ...choice, [slotKey]: current };
}
