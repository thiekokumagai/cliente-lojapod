import { useId, useState } from "react";
import { Minus, Plus, X } from "lucide-react";
import { useCart } from "@/contexts/CartContext";
import type { OrderBumpSuggestion } from "@/services/order-bumps";
import ProductVariationModal from "@/components/ProductVariationModal";
import { buildImageUrl } from "@/utils/image-url";
import { convertSuggestionToProduct } from "@/utils/order-bump-product";
import {
  canIncrease,
  decrease,
  groupOrderBumpsByTitle,
  increase,
  type BumpLine,
  type BumpSelection,
} from "@/utils/order-bump-selection";

const formatPrice = (price: number) => `R$ ${price.toFixed(2).replace(".", ",")}`;

// Preço na mesma cor da listagem de produtos (a cor de preço que a loja configurou)
const PRICE_STYLE = { color: "var(--price-color, var(--primary-custom, #dc2626))" };

interface ProductOrderBumpGroupProps {
  lines: BumpLine[];
  selection: BumpSelection;
  onChange: (selection: BumpSelection) => void;
}

/**
 * "Peça também" dentro da tela do produto: um produto por linha (foto, nome e preço, "+" à direita).
 * Oferta sem variação: o "+" soma e vira − quantidade +. Oferta com variação (ex.: Nicotina): o "+" abre a
 * escolha da variação, e as escolhidas aparecem embaixo do nome (toque para tirar uma).
 * Nada vai para o carrinho aqui: quem coloca é o botão "Adicionar" da tela do produto.
 */
const ProductOrderBumpGroup = ({ lines, selection, onChange }: ProductOrderBumpGroupProps) => {
  const { items } = useCart();
  const baseId = useId();
  const [choosing, setChoosing] = useState<OrderBumpSuggestion | null>(null);
  const [choosingOption, setChoosingOption] = useState<string | null>(null);

  if (lines.length === 0) return null;

  const offers = Array.from(new Map(lines.map((l) => [l.offer.bumpId, l.offer])).values());
  const groups = groupOrderBumpsByTitle(offers);
  const linesOf = (offer: OrderBumpSuggestion) => lines.filter((l) => l.offer.bumpId === offer.bumpId);

  // O que já está no carrinho dessa linha (produto, e a mesma variação quando houver) conta no estoque
  const inCart = (line: BumpLine) =>
    items
      .filter((i) => i.product.id === line.offer.product.id && (!line.variation || i.selectedVariation === line.variation))
      .reduce((sum, i) => sum + i.quantity, 0);

  const add = (line: BumpLine | undefined) => {
    if (line) onChange(increase(selection, line, inCart(line)));
  };

  const pickVariation = (variation: string) => {
    if (choosing) add(linesOf(choosing).find((l) => l.variation === variation));
    setChoosing(null);
  };

  return (
    <div className="mt-6 space-y-5" data-testid="product-order-bump-group">
      {groups.map((group, groupIndex) => {
        const headingId = `${baseId}-title-${groupIndex}`;
        const count = group.offers.reduce(
          (sum, offer) => sum + linesOf(offer).reduce((s, l) => s + (selection[l.key] ?? 0), 0),
          0,
        );

        return (
          <section key={group.title} className="space-y-3 impact:space-y-0 impact:overflow-hidden impact:rounded-md impact:bg-card impact:shadow-card" aria-labelledby={headingId} data-testid="product-order-bump-section">
            <div className="flex items-center justify-between gap-3 impact:bg-foreground impact:px-3 impact:py-2.5 impact:text-background">
              <h3 id={headingId} className="text-base font-semibold text-foreground impact:text-sm impact:font-extrabold impact:uppercase impact:tracking-[0.12em] impact:text-background">
                {group.title}
              </h3>
              {count > 0 && (
                <span className="shrink-0 text-sm font-semibold tabular-nums text-muted-foreground impact:rounded-[3px] impact:bg-primary impact:px-2 impact:py-0.5 impact:text-[11px] impact:font-black impact:uppercase impact:text-primary-foreground" aria-live="polite">
                  {count} {count === 1 ? "selecionado" : "selecionados"}
                </span>
              )}
            </div>

            <ul className="divide-y divide-border/50 impact:px-3" aria-label={`Sugestões: ${group.title}`}>
              {group.offers.map((offer) => {
                const offerLines = linesOf(offer);
                const isVariation = offer.product.hasVariations;
                const quickLine = isVariation ? undefined : offerLines[0];
                const quickQty = quickLine ? selection[quickLine.key] ?? 0 : 0;
                const chosenVariations = isVariation ? offerLines.filter((l) => (selection[l.key] ?? 0) > 0) : [];
                const canAddAny = offerLines.some((l) => canIncrease(selection, l, inCart(l)));
                const price = Number(offer.product.price);
                const original = Number(offer.product.originalPrice);

                return (
                  <li key={offer.bumpId} className="flex items-center gap-3 py-3">
                    <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-muted impact:rounded-[3px]">
                      {offer.product.imageUrl ? (
                        <img
                          src={buildImageUrl(offer.product.imageUrl)}
                          alt={offer.product.title}
                          loading="lazy"
                          decoding="async"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-[10px] text-muted-foreground">Sem foto</div>
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <h4 className="line-clamp-2 text-sm font-medium leading-5 text-foreground impact:font-bold">{offer.product.title}</h4>
                      <div className="mt-0.5 flex flex-wrap items-baseline gap-x-1.5">
                        <span className="text-sm font-semibold tabular-nums impact:font-impact impact:text-xl impact:font-normal impact:leading-none impact:tracking-wide" style={PRICE_STYLE}>{formatPrice(price)}</span>
                        {offer.product.hasDiscount && original > price && (
                          <span className="text-xs text-muted-foreground line-through">{formatPrice(original)}</span>
                        )}
                      </div>

                      {chosenVariations.length > 0 && (
                        <div className="mt-1 flex flex-wrap gap-1">
                          {chosenVariations.map((l) => (
                            <button
                              key={l.key}
                              type="button"
                              onClick={() => onChange(decrease(selection, l.key))}
                              aria-label={`Tirar um ${offer.product.title} (${l.variation})`}
                              className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary impact:rounded-[3px] impact:bg-primary impact:text-[11px] impact:font-extrabold impact:uppercase impact:text-primary-foreground"
                            >
                              {l.variation} ×{selection[l.key]}
                              <X className="h-3 w-3" aria-hidden="true" />
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    {quickLine && quickQty > 0 ? (
                      <div className="flex h-10 shrink-0 items-center gap-2 rounded-xl bg-primary px-1.5 text-primary-foreground impact:gap-1.5 impact:rounded-[3px] impact:bg-foreground impact:px-1 impact:text-background">
                        <button
                          type="button"
                          onClick={() => onChange(decrease(selection, quickLine.key))}
                          aria-label={`Diminuir ${offer.product.title}`}
                          className="flex h-7 w-7 items-center justify-center rounded-full bg-primary-foreground/20 impact:h-8 impact:w-8 impact:rounded-[2px] impact:bg-background/15"
                        >
                          <Minus className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <span className="min-w-5 text-center text-sm font-semibold tabular-nums impact:font-impact impact:text-lg impact:font-normal impact:leading-none" aria-live="polite">
                          {quickQty}
                        </span>
                        <button
                          type="button"
                          disabled={!canIncrease(selection, quickLine, inCart(quickLine))}
                          onClick={() => add(quickLine)}
                          aria-label={`Adicionar ${offer.product.title}`}
                          className="flex h-7 w-7 items-center justify-center rounded-full bg-primary-foreground/20 impact:h-8 impact:w-8 impact:rounded-[2px] impact:bg-primary impact:text-primary-foreground disabled:cursor-not-allowed disabled:bg-muted/40 disabled:text-muted-foreground disabled:opacity-50"
                        >
                          <Plus className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    ) : (                      <button
                        type="button"
                        disabled={!canAddAny}
                        onClick={() => (isVariation ? setChoosing(offer) : add(quickLine))}
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-md transition-transform hover:scale-110 active:scale-95 impact:h-10 impact:w-10 impact:rounded-[3px] impact:shadow-none impact:hover:scale-100 disabled:cursor-not-allowed disabled:opacity-40"
                        aria-label={`Adicionar ${offer.product.title}`}
                      >
                        <Plus className="h-5 w-5 stroke-[2.5]" aria-hidden="true" />
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>          </section>
        );
      })}

      {choosing && (
        <ProductVariationModal
          product={convertSuggestionToProduct(choosing)}
          selectedOption={choosingOption}
          onSelect={setChoosingOption}
          onClose={() => {
            setChoosing(null);
            setChoosingOption(null);
          }}
          isComboStep
          onConfirmVariation={pickVariation}
          customConfirmLabel="Escolher"
        />
      )}
    </div>
  );
};

export default ProductOrderBumpGroup;
