import type { Product, ProductVariationGroup } from "@/data/products";
import type { OrderBumpSuggestion } from "@/services/order-bumps";
import { buildImageUrl } from "@/utils/image-url";

/** Variações que a API pode mandar junto da sugestão (produto com tamanho, sabor...). */
interface RawVariation {
  variation?: { title?: string; options?: Array<{ value: string }> } | null;
}

/**
 * Converte a sugestão da API ("Peça também") em um produto do carrinho, com o preço da OFERTA
 * (preço promocional da regra ou desconto), que é o preço que a API aceita no pedido.
 * Usado pelo carrinho e pelo grupo dentro da tela do produto.
 */
export function convertSuggestionToProduct(sug: OrderBumpSuggestion): Product {
  const raw = sug.product;

  // Monta os variationGroups caso o produto tenha variações. A variação é global da loja (ex.: "Nicotina"
  // com 3mg...50mg): só entram os valores que ESTE produto tem em algum item com estoque, com o estoque deles.
  const variationGroups: ProductVariationGroup[] = [];
  const rawVariations = (raw as unknown as { variations?: RawVariation[] }).variations;
  const stockByValue = new Map<string, number>();
  for (const it of raw.items || []) {
    for (const opt of it.options || []) {
      const value = opt.option.value;
      stockByValue.set(value, (stockByValue.get(value) ?? 0) + (it.stock || 0));
    }
  }
  if (rawVariations && rawVariations.length > 0) {
    for (const vItem of rawVariations) {
      const v = vItem?.variation;
      if (!v || !v.options || v.options.length === 0) continue;

      const options = v.options
        .filter((opt) => (stockByValue.get(opt.value) ?? 0) > 0)
        .map((opt) => ({
          label: opt.value,
          available: true,
          stock: stockByValue.get(opt.value) ?? 0,
        }));

      if (options.length > 0) {
        variationGroups.push({
          name: v.title || "Variação",
          options,
        });
      }
    }
  }

  const rawPrice = Number(raw.price);
  const rawOrig = Number(raw.originalPrice);
  const finalPrice = rawPrice > 0 ? rawPrice : rawOrig > 0 ? rawOrig : 0;
  const hasDiscount = !!raw.hasDiscount && rawOrig > finalPrice;

  return {
    id: raw.id,
    name: raw.title,
    image: raw.imageUrl ? buildImageUrl(raw.imageUrl) : "",
    images: raw.imageUrl ? [buildImageUrl(raw.imageUrl)] : [],
    category: "",
    description: "",
    price: finalPrice,
    oldPrice: hasDiscount ? rawOrig : undefined,
    isPromo: hasDiscount,
    stock: raw.totalStock,
    isCustomizable: Boolean(raw.isCustomizable),
    variationGroups: variationGroups.length > 0 ? variationGroups : undefined,
    items: (raw.items || []).map((it) => ({
      stock: it.stock,
      options: (it.options || []).map((opt) => ({
        option: {
          id: opt.option.id,
          value: opt.option.value,
        },
      })),
    })),
  };
}
