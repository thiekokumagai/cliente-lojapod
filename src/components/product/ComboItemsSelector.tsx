import type { Product } from "@/data/products";
import { isOptionAvailableGivenSelections } from "@/utils/variation-stock";
import {
  getSlotVariation,
  type ComboChoice,
  type ComboSelectionSlot,
} from "@/utils/combo-selection";

interface ComboItemsSelectorProps {
  product: Product;
  slots: ComboSelectionSlot[];
  choice: ComboChoice;
  onSelect: (slotKey: string, groupName: string, optionLabel: string) => void;
  /** Trava as opções (ex.: combo já está no carrinho com estas escolhas). */
  disabled?: boolean;
  className?: string;
}

/**
 * Lista os produtos do combo e, para os que têm variação sem valor fixo no combo,
 * as opções que o cliente precisa escolher (uma por grupo de variação).
 */
const ComboItemsSelector = ({
  product,
  slots,
  choice,
  onSelect,
  disabled = false,
  className = "mt-4",
}: ComboItemsSelectorProps) => {
  if (!product.isCombo || !product.comboItems || product.comboItems.length === 0) return null;

  return (
    <div
      className={`${className} space-y-2 rounded-xl border border-indigo-100 bg-indigo-50/50 p-3.5`}
      data-testid="combo-items"
    >
      <span className="block text-xs font-bold uppercase tracking-wider text-indigo-900">
        Produtos inclusos neste combo:
      </span>
      <div className="space-y-2">
        {product.comboItems.map((item, idx) => {
          const slot = slots.find((s) => s.key === `${item.productId}-${idx}`);
          const picked = slot ? choice[slot.key] || {} : {};
          const variationLabel = item.variation || (slot ? getSlotVariation(slot, choice) : undefined);

          return (
            <div
              key={`${item.productId}-${idx}`}
              className="flex flex-col rounded-lg border border-slate-100 bg-white p-2.5 text-xs text-slate-700 shadow-xs"
            >
              <div className="flex items-center justify-between gap-3">
                <span className="font-semibold text-slate-800">
                  {item.quantity}x {item.productName}
                  {variationLabel ? ` (${variationLabel})` : ""}
                </span>
                <span className="shrink-0 font-medium text-slate-500">
                  R$ {item.productPrice.toFixed(2).replace(".", ",")} un.
                </span>
              </div>

              {slot && (
                <div className="mt-2.5 space-y-2.5 border-t border-slate-100 pt-2">
                  {slot.groups.map((group) => (
                    <div key={group.name} className="space-y-1.5">
                      <div className="rounded-md bg-slate-50 px-2 py-1.5">
                        <p className="text-xs font-bold text-slate-900">
                          {item.productName} - {group.name}
                          {!picked[group.name] && (
                            <span className="ml-1.5 font-semibold text-primary">Obrigatório</span>
                          )}
                        </p>
                        <p className="text-[11px] text-muted-foreground">Escolha 1 opção</p>
                      </div>

                      <div className="space-y-0 divide-y divide-border/40">
                        {group.options.map((option) => {
                          const isSelected = picked[group.name] === option.label;
                          const cp = item.componentProduct;
                          const isAvailable =
                            option.available &&
                            (cp
                              ? isOptionAvailableGivenSelections(cp, group.name, option.label, {
                                  ...picked,
                                  [group.name]: option.label,
                                })
                              : true);
                          const isBlocked = !isAvailable || disabled;

                          return (
                            <button
                              key={option.label}
                              type="button"
                              role="radio"
                              aria-checked={isSelected}
                              aria-label={`${item.productName}: ${option.label}`}
                              onClick={() => !isBlocked && onSelect(slot.key, group.name, option.label)}
                              disabled={isBlocked}
                              className={`flex w-full items-center justify-between py-2.5 text-left transition-colors ${
                                isBlocked ? "cursor-not-allowed" : "cursor-pointer hover:bg-muted/40"
                              } ${!isAvailable || (disabled && !isSelected) ? "opacity-50" : ""}`}
                            >
                              <p
                                className={`px-2 text-sm font-medium ${
                                  isAvailable ? "text-foreground" : "text-muted-foreground line-through"
                                }`}
                              >
                                {option.label}
                              </p>
                              <div className="mr-2 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-primary">
                                {isSelected && <div className="h-2.5 w-2.5 rounded-full bg-primary" />}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default ComboItemsSelector;
