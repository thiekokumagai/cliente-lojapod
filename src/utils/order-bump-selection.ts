import type { SelectedProduct } from "@/data/products";
import type { OrderBumpProductItem, OrderBumpSuggestion } from "@/services/order-bumps";
import { convertSuggestionToProduct } from "@/utils/order-bump-product";
import { requiresProductDetails } from "@/utils/business-type";
import type { BusinessType } from "@/hooks/useStoreSettings";

/**
 * Escolha das ofertas "Peça também" dentro da tela do produto. O "+" só GUARDA a escolha aqui; o
 * botão "Adicionar" é que coloca o produto e as ofertas no carrinho.
 *
 * Cada oferta vira uma ou mais LINHAS: oferta sem variação = uma linha; oferta com variação (ex.: juice
 * com Nicotina 35mg / 50mg) = uma linha por opção com estoque, para o cliente escolher direto ali.
 */

/** Chave da linha (`bumpId` ou `bumpId::variação`) -> quantidade escolhida. */
export type BumpSelection = Record<string, number>;

export const DEFAULT_ORDER_BUMP_TITLE = "Peça também";

export interface OrderBumpGroup {
  title: string;
  offers: OrderBumpSuggestion[];
}

/** Uma linha escolhível da oferta: a oferta inteira ou uma das variações dela. */
export interface BumpLine {
  key: string;
  offer: OrderBumpSuggestion;
  /** Variação no formato do carrinho ("35mg", "P / Azul"). Vazio na oferta sem variação. */
  variation?: string;
  /** Estoque desta linha (da variação, ou o total da oferta sem variação). */
  stock: number;
}

/**
 * Agrupa sugestões pelo título da seção (normalizando espaços nas pontas e usando fallback padrão
 * quando vazio), preservando a ordem da primeira aparição de cada título e dos itens dentro dele.
 */
export function groupOrderBumpsByTitle(
  offers: OrderBumpSuggestion[],
  fallbackTitle = DEFAULT_ORDER_BUMP_TITLE,
): OrderBumpGroup[] {
  const groups: OrderBumpGroup[] = [];
  const byTitle = new Map<string, OrderBumpGroup>();

  for (const offer of offers) {
    const title = offer.sectionTitle?.trim() || fallbackTitle;
    let group = byTitle.get(title);
    if (!group) {
      group = { title, offers: [] };
      byTitle.set(title, group);
      groups.push(group);
    }
    group.offers.push(offer);
  }

  return groups;
}

const round2 = (v: number) => Math.round(v * 100) / 100;

/** Total de unidades escolhidas. */
export const selectedCount = (selection: BumpSelection): number =>
  Object.values(selection).reduce((sum, qty) => sum + qty, 0);

/** Produto com montagem (loja de comida): fica só no carrinho, onde o "+" abre a tela do produto. */
const needsAssembly = (offer: OrderBumpSuggestion, businessType?: BusinessType): boolean =>
  requiresProductDetails({ isCustomizable: offer.product.isCustomizable }, businessType);

/**
 * A oferta entra com um toque, sem escolher nada? Não quando tem variação (essa é escolhida pelas
 * linhas) ou montagem.
 */
export const isQuickOffer = (offer: OrderBumpSuggestion, businessType?: BusinessType): boolean =>
  !offer.product.hasVariations && !needsAssembly(offer, businessType);

interface RawVariationRef {
  variation?: { id?: string } | null;
}

/** Variação do item no formato do carrinho: valores das opções na ordem das variações do produto. */
export function itemVariationLabel(offer: OrderBumpSuggestion, item: OrderBumpProductItem): string {
  const order = ((offer.product as unknown as { variations?: RawVariationRef[] }).variations ?? [])
    .map((v) => v?.variation?.id)
    .filter((id): id is string => Boolean(id));
  const options = [...(item.options ?? [])];
  if (order.length > 0) {
    const pos = (id?: string) => {
      const i = id ? order.indexOf(id) : -1;
      return i < 0 ? order.length : i;
    };
    options.sort((a, b) => pos(a.option.variation?.id) - pos(b.option.variation?.id));
  }
  return options
    .map((o) => o.option.value?.trim())
    .filter(Boolean)
    .join(" / ");
}

/** Linhas que a tela do produto mostra: ofertas rápidas e cada variação com estoque das ofertas com variação. */
export function buildBumpLines(offers: OrderBumpSuggestion[], businessType?: BusinessType): BumpLine[] {
  const lines: BumpLine[] = [];
  for (const offer of offers) {
    if (needsAssembly(offer, businessType)) continue;
    if (!offer.product.hasVariations) {
      if (offer.product.totalStock > 0) {
        lines.push({ key: offer.bumpId, offer, stock: offer.product.totalStock });
      }
      continue;
    }
    for (const item of offer.product.items ?? []) {
      const variation = itemVariationLabel(offer, item);
      if (!variation || item.stock <= 0) continue;
      lines.push({ key: `${offer.bumpId}::${variation}`, offer, variation, stock: item.stock });
    }
  }
  return lines;
}

/** Ofertas que têm pelo menos uma linha na tela do produto. */
export const offersForProductScreen = (
  offers: OrderBumpSuggestion[],
  businessType?: BusinessType,
): OrderBumpSuggestion[] => {
  const withLines = new Set(buildBumpLines(offers, businessType).map((l) => l.offer.bumpId));
  return offers.filter((offer) => withLines.has(offer.bumpId));
};

/** Quantas unidades dessa linha ainda cabem: o estoque menos o que já está no carrinho. */
export const stockLeft = (line: BumpLine, alreadyInCart: number): number =>
  Math.max(0, line.stock - alreadyInCart);

/** Dá para somar mais uma unidade? Respeita o estoque da linha (descontando o carrinho). */
export function canIncrease(selection: BumpSelection, line: BumpLine, alreadyInCart = 0): boolean {
  return (selection[line.key] ?? 0) < stockLeft(line, alreadyInCart);
}

export function increase(selection: BumpSelection, line: BumpLine, alreadyInCart = 0): BumpSelection {
  if (!canIncrease(selection, line, alreadyInCart)) return selection;
  return { ...selection, [line.key]: (selection[line.key] ?? 0) + 1 };
}

export function decrease(selection: BumpSelection, key: string): BumpSelection {
  const current = selection[key] ?? 0;
  if (current <= 0) return selection;
  const next = { ...selection };
  if (current === 1) delete next[key];
  else next[key] = current - 1;
  return next;
}

/** Tira da escolha as linhas que não existem mais (a lista mudou de produto, acabou o estoque...). */
export function pruneSelection(selection: BumpSelection, lines: BumpLine[]): BumpSelection {
  const valid = new Set(lines.map((l) => l.key));
  const entries = Object.entries(selection).filter(([key, qty]) => valid.has(key) && qty > 0);
  return entries.length === Object.keys(selection).length ? selection : Object.fromEntries(entries);
}

export interface ChosenOffer {
  offer: OrderBumpSuggestion;
  quantity: number;
  variation?: string;
}

/** Linhas escolhidas com a quantidade de cada uma. */
export function chosenOffers(selection: BumpSelection, lines: BumpLine[]): ChosenOffer[] {
  return lines
    .filter((line) => (selection[line.key] ?? 0) > 0)
    .map((line) => ({ offer: line.offer, quantity: selection[line.key], variation: line.variation }));
}

/** Soma em R$ das linhas escolhidas, ao preço da oferta (o mesmo que a API aceita no pedido). */
export function selectionTotal(selection: BumpSelection, lines: BumpLine[]): number {
  return round2(
    chosenOffers(selection, lines).reduce((sum, { offer, quantity }) => sum + Number(offer.product.price) * quantity, 0),
  );
}

/**
 * Coloca as escolhas no carrinho, cada uma como linha própria (produto + variação + id da oferta), com
 * o preço da oferta. A quantidade da oferta não multiplica pela do produto principal.
 */
export function addChosenOffersToCart(
  chosen: ChosenOffer[],
  addToCart: (item: SelectedProduct & { isOrderBump?: boolean; orderBumpId?: string }) => void,
  updateQuantity: (
    productId: string,
    quantity: number,
    selectedVariation?: string,
    orderBumpId?: string | null,
  ) => void,
  businessType?: BusinessType,
): void {
  for (const { offer, quantity, variation } of chosen) {
    if (needsAssembly(offer, businessType)) continue; // montagem é escolhida no carrinho
    if (offer.product.hasVariations && !variation) continue; // sem a variação escolhida não entra
    addToCart({
      product: convertSuggestionToProduct(offer),
      selectedVariation: variation,
      isOrderBump: true,
      orderBumpId: offer.bumpId,
      orderBumpTrigger: {
        triggerType: offer.triggerType,
        triggerProductId: offer.triggerProductId,
        triggerProductIds: offer.triggerProductIds,
        triggerCategoryId: offer.triggerCategoryId,
        triggerCategoryIds: offer.triggerCategoryIds,
      },
    });
    if (quantity > 1) {
      updateQuantity(offer.product.id, quantity, variation, offer.bumpId);
    }
  }
}
