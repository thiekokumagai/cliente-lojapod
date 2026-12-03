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

interface ProductOrderBumpGroupProps {
  lines: BumpLine[];
  selection: BumpSelection;
  onChange: (selection: BumpSelection) => void;
}

/**
 * "Peça também" dentro da tela do produto, no mesmo formato da sacola: cards com foto, preço e "+".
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
          <section key={group.title} className="space-y-3" aria-labelledby={headingId} data-testid="product-order-bump-section">
            <div className="flex items-center justify-between gap-3">
              <h3 id={headingId} className="text-base font-semibold text-foreground">
                {group.title}
              </h3>
              {count > 0 && (
                <span className="shrink-0 text-sm font-semibold tabular-nums text-muted-foreground" aria-live="polite">
                  {count} {count === 1 ? "selecionado" : "selecionados"}
                </span>
              )}
            </div>

            <div
              className="flex gap-3 overflow-x-auto pb-2 snap-x snap-mandatory scrollbar-none no-scrollbar"
              role="list"
              aria-label={`Sugestões: ${group.title}`}
            >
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
                  <article key={offer.bumpId} className="w-[122px] shrink-0 snap-start sm:w-[134px]" role="listitem">
                    <div className="relative h-[120px] overflow-hidden rounded-3xl bg-muted sm:h-[138px]">
                      {offer.product.imageUrl ? (
                        <img
                          src={buildImageUrl(offer.product.imageUrl)}
                          alt={offer.product.title}
                          loading="lazy"
                          decoding="async"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-sm text-muted-foreground">Sem foto</div>
                      )}

                      {quickLine && quickQty > 0 ? (
                        <div className="absolute bottom-2 right-2 flex items-center gap-1 rounded-full bg-background p-1 shadow-md">
                          <button
                            type="button"
                            onClick={() => onChange(decrease(selection, quickLine.key))}
                            aria-label={`Diminuir ${offer.product.title}`}
                            className="flex h-9 w-9 items-center justify-center rounded-full text-foreground transition-colors hover:bg-muted"
                          >
                            <Minus className="h-4 w-4" aria-hidden="true" />
                          </button>
                          <span className="min-w-5 text-center text-sm font-semibold tabular-nums text-foreground" aria-live="polite">
                            {quickQty}
                          </span>
                          <button
                            type="button"
                            disabled={!canIncrease(selection, quickLine, inCart(quickLine))}
                            onClick={() => add(quickLine)}
                            aria-label={`Adicionar ${offer.product.title}`}
                            className="flex h-9 w-9 items-center justify-center rounded-full text-primary transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            <Plus className="h-5 w-5" aria-hidden="true" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={!canAddAny}
                          onClick={() => (isVariation ? setChoosing(offer) : add(quickLine))}
                          className="absolute bottom-2.5 right-2.5 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-md transition-transform hover:scale-110 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 sm:h-[38px] sm:w-[38px]"
                          aria-label={`Adicionar ${offer.product.title}`}
                        >
                          <Plus className="h-5 w-5 stroke-[2.5]" aria-hidden="true" />
                        </button>
                      )}
                    </div>

                    <div className="pt-2">
                      <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                        <span className="text-sm font-semibold tabular-nums text-primary">{formatPrice(price)}</span>
                        {offer.product.hasDiscount && original > price && (
                          <span className="text-xs text-muted-foreground line-through">{formatPrice(original)}</span>
                        )}
                      </div>
                      <h4 className="mt-1 line-clamp-2 min-h-10 text-sm leading-5 text-foreground">{offer.product.title}</h4>

                      {chosenVariations.length > 0 && (
                        <div className="mt-1 flex flex-wrap gap-1">
                          {chosenVariations.map((l) => (
                            <button
                              key={l.key}
                              type="button"
                              onClick={() => onChange(decrease(selection, l.key))}
                              aria-label={`Tirar um ${offer.product.title} (${l.variation})`}
                              className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary"
                            >
                              {l.variation} ×{selection[l.key]}
                              <X className="h-3 w-3" aria-hidden="true" />
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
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
