import type { Product } from "@/data/products";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Minus, Plus, ShoppingCart, X, BellRing } from "lucide-react";
import { useCart } from "@/contexts/CartContext";
import { useStoreSettings } from "@/hooks/useStoreSettings";
import { StockNotificationModal } from "@/components/StockNotificationModal";
import {
  isOptionAvailableGivenSelections,
  getSelectedCombinationStock,
} from "@/utils/variation-stock";
import { getReservedStockInCart } from "@/utils/cart-stock";
import { isSameCartLine } from "@/utils/cart-lines";

interface ProductVariationModalProps {
  product: Product;
  selectedOption: string | null;
  onSelect: (option: string) => void;
  onClose: () => void;
  onConfirm?: () => void;
  customTitle?: string;
  customSubtitle?: string;
  customConfirmLabel?: string;
  onConfirmVariation?: (variation: string) => void;
  isComboStep?: boolean;
  isOpen?: boolean;
}

const ProductVariationModal = ({
  product,
  selectedOption,
  onSelect,
  onClose,
  onConfirm,
  customTitle,
  customSubtitle,
  customConfirmLabel,
  onConfirmVariation,
  isComboStep = false,
  isOpen = true,
}: ProductVariationModalProps) => {
  const { items, addToCart, updateQuantity, removeFromCart, triggerAddedModal } = useCart();
  const { data: storeSettings } = useStoreSettings();
  const autoCloseTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [displayQuantity, setDisplayQuantity] = useState(0);
  const [isLocked, setIsLocked] = useState(false);
  const [showNotificationModal, setShowNotificationModal] = useState(false);

  const allGroups = useMemo(() => {
    return product.variationGroups && product.variationGroups.length > 0
      ? product.variationGroups
      : product.variationGroup
        ? [product.variationGroup]
        : [];
  }, [product.variationGroups, product.variationGroup]);

  const allOptions = useMemo(() => {
    return allGroups.flatMap((g) => g.options);
  }, [allGroups]);

  const availableOptions = useMemo(() => {
    return allOptions.filter((option) => option.available);
  }, [allOptions]);

  const [selections, setSelections] = useState<Record<string, string>>(() => {
    if (!selectedOption) return {};
    const parts = selectedOption.split(" / ").map((p) => p.trim());
    const initial: Record<string, string> = {};
    parts.forEach((part) => {
      const group = allGroups.find((g) =>
        g.options.some((o) => o.label === part)
      );
      if (group) {
        initial[group.name] = part;
      }
    });
    return initial;
  });

  // Atualizar seleções sempre que o produto ou a opção selecionada mudar
  useEffect(() => {
    if (!selectedOption) {
      setSelections({});
      return;
    }
    const parts = selectedOption.split(" / ").map((p) => p.trim());
    const initial: Record<string, string> = {};
    parts.forEach((part) => {
      const group = allGroups.find((g) =>
        g.options.some((o) => o.label === part)
      );
      if (group) {
        initial[group.name] = part;
      }
    });
    setSelections(initial);
  }, [product.id, selectedOption, allGroups]);

  const combinedVariation = useMemo(() => {
    return allGroups
      .map((g) => selections[g.name])
      .filter(Boolean)
      .join(" / ");
  }, [allGroups, selections]);

  const allSelected = useMemo(() => {
    if (allGroups.length === 0) return false;
    return allGroups.every((g) => !!selections[g.name]);
  }, [allGroups, selections]);

  const combinationStock = useMemo(() => {
    return getSelectedCombinationStock(
      product,
      selections,
      allGroups.map((g) => g.name)
    );
  }, [product, selections, allGroups]);

  const reservedInCombosAndCart = useMemo(() => {
    if (!combinedVariation) return 0;
    // Calculate total reserved across all items in cart (including combos)
    return getReservedStockInCart(items, product.id, combinedVariation);
  }, [items, product.id, combinedVariation]);

  const effectiveRemainingStock = useMemo(() => {
    if (combinationStock === null) return null;
    return Math.max(0, combinationStock - reservedInCombosAndCart);
  }, [combinationStock, reservedInCombosAndCart]);

  const isCombinationUnavailable = useMemo(() => {
    if (combinationStock === null) return false;
    if (isComboStep) {
      // In a combo step, the stock might be reserved by the combo already in the cart.
      // The option itself is valid if raw combinationStock > 0.
      return combinationStock <= 0;
    }
    return effectiveRemainingStock !== null && effectiveRemainingStock <= 0;
  }, [combinationStock, effectiveRemainingStock, isComboStep]);

  const canAddToCart = allSelected && !isCombinationUnavailable;

  const quantityInCart = useMemo(() => {
    if (isComboStep) return 0;
    if (!combinedVariation) return 0;

    const cartItem = items.find((item) =>
      isSameCartLine(item, product.id, combinedVariation, (product as any).orderBumpId),
    );

    return cartItem?.quantity ?? 0;
  }, [items, product.id, combinedVariation, isComboStep]);

  useEffect(() => {
    if (isComboStep) {
      setDisplayQuantity(0);
      setIsLocked(false);
      return;
    }

    if (!combinedVariation || !allSelected) {
      setDisplayQuantity(0);
      setIsLocked(false);
      return;
    }

    if (quantityInCart > 0) {
      setDisplayQuantity(quantityInCart);
      return;
    }

    if (!isLocked) {
      setDisplayQuantity(0);
    }
  }, [quantityInCart, combinedVariation, allSelected, isLocked, isComboStep]);

  useEffect(() => {
    return () => {
      if (autoCloseTimeoutRef.current) {
        clearTimeout(autoCloseTimeoutRef.current);
      }
    };
  }, []);

  const handleOptionSelect = (groupName: string, optionLabel: string) => {
    if (displayQuantity > 0) return;

    setSelections((prev) => {
      const next = { ...prev };
      if (next[groupName] === optionLabel) {
        delete next[groupName];
      } else {
        next[groupName] = optionLabel;
      }

      const nextCombined = allGroups
        .map((g) => next[g.name])
        .filter(Boolean)
        .join(" / ");

      onSelect(nextCombined);
      return next;
    });
  };

  const startAutoClose = (variation: string) => {
    triggerAddedModal({ product, selectedVariation: variation });
    onClose();
  };

  const handleBuy = () => {
    if (!combinedVariation || !canAddToCart) return;
    if (isComboStep && onConfirmVariation) {
      onConfirmVariation(combinedVariation);
      onClose();
      return;
    }
    if (onConfirm) {
      onConfirm();
      return;
    }
    setDisplayQuantity(1);
    setIsLocked(true);
    addToCart({
      product,
      selectedVariation: combinedVariation,
      isOrderBump: (product as any).isOrderBump,
      orderBumpId: (product as any).orderBumpId,
      orderBumpTrigger: (product as any).orderBumpTrigger,
    } as any);
    startAutoClose(combinedVariation);
  };

  const handleDecrease = () => {
    if (!combinedVariation || displayQuantity === 0) return;

    const nextQuantity = displayQuantity - 1;
    setDisplayQuantity(nextQuantity);

    if (nextQuantity <= 0) {
      setIsLocked(false);
      removeFromCart(product.id, combinedVariation, (product as any).orderBumpId);
      return;
    }

    updateQuantity(product.id, nextQuantity, combinedVariation, (product as any).orderBumpId);
  };

  const isAtLimit = useMemo(() => {
    if (effectiveRemainingStock !== null && displayQuantity >= effectiveRemainingStock) return true;
    return false;
  }, [effectiveRemainingStock, displayQuantity]);

  const handleIncrease = () => {
    if (!combinedVariation || displayQuantity === 0) return;
    if (isAtLimit) return;

    const nextQuantity = displayQuantity + 1;
    setDisplayQuantity(nextQuantity);
    updateQuantity(product.id, nextQuantity, combinedVariation, (product as any).orderBumpId);
  };

  if (!isOpen || allGroups.length === 0) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-sm rounded-2xl bg-card p-6 shadow-xl impact:overflow-hidden impact:p-5 impact:pt-0"
        onClick={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute right-3 top-3 text-muted-foreground hover:text-foreground impact:z-10 impact:flex impact:h-9 impact:w-9 impact:items-center impact:justify-center impact:rounded-md impact:bg-white/15 impact:text-primary-foreground impact:hover:text-primary-foreground"
          aria-label="Fechar seleção de variação"
        >
          <X className="h-5 w-5" />
        </button>

        {/* Nos outros templates esta div não muda nada; no Impacto vira a faixa na cor da loja */}
        <div className="impact:-mx-5 impact:bg-primary impact:px-5 impact:pb-4 impact:pt-4 impact:text-primary-foreground">
          <p className="text-sm font-medium uppercase tracking-wide text-muted-foreground impact:pr-10 impact:text-[11px] impact:font-bold impact:tracking-[0.14em] impact:text-primary-foreground/80">
            {customSubtitle || "Escolha a variação"}
          </p>
          <h3 className="mt-1 pr-8 text-lg font-bold text-foreground impact:pr-10 impact:font-impact impact:text-2xl impact:font-normal impact:uppercase impact:leading-[1.15] impact:tracking-wide impact:text-primary-foreground">
            {customTitle || product.name}
          </h3>
        </div>

        <div className="mt-5 space-y-4">
          {allGroups.map((group) => (
            <div key={group.name}>
              <p className="text-sm font-medium text-foreground impact:text-xs impact:font-extrabold impact:uppercase impact:tracking-[0.14em]">{group.name}</p>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {group.options.map((option) => {
                  const isSelected = selections[group.name] === option.label;
                  const isAvailable =
                    option.available &&
                    isOptionAvailableGivenSelections(
                      product,
                      group.name,
                      option.label,
                      selections
                    );

                  return (
                    <button
                      key={option.label}
                      type="button"
                      onClick={() => isAvailable && displayQuantity === 0 && handleOptionSelect(group.name, option.label)}
                      disabled={!isAvailable || displayQuantity > 0}
                      className={`rounded-xl border px-4 py-3 text-sm font-medium transition-colors impact:rounded-[3px] impact:border-2 impact:font-bold ${
                        isAvailable
                          ? isSelected
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border bg-background text-foreground hover:bg-secondary"
                          : "cursor-not-allowed border-border bg-muted text-muted-foreground line-through opacity-60"
                      } ${displayQuantity > 0 && !isSelected ? "opacity-60" : ""}`}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        {availableOptions.length === 0 && (
          <p className="mt-4 text-sm text-destructive">
            Nenhuma variação disponível no momento.
          </p>
        )}

        {displayQuantity > 0 ? (
          <div className="mt-6 space-y-3">
            <div className="flex items-center justify-between rounded-xl bg-primary px-4 py-3 text-primary-foreground impact:rounded-[3px] impact:bg-foreground impact:px-3 impact:py-2.5 impact:tabular-nums">
              <button
                type="button"
                onClick={handleDecrease}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-primary-foreground/20 impact:rounded-[2px] impact:bg-primary-foreground/15"
                aria-label="Diminuir quantidade"
              >
                <Minus className="h-4 w-4" />
              </button>

              <span className="text-base font-semibold impact:font-impact impact:text-xl impact:font-normal impact:leading-none">{displayQuantity}</span>

              <button
                type="button"
                disabled={isAtLimit}
                onClick={handleIncrease}
                className={`flex h-8 w-8 items-center justify-center rounded-full impact:rounded-[2px] ${isAtLimit ? "bg-muted/40 text-muted-foreground opacity-50 cursor-not-allowed" : "bg-primary-foreground/20"}`}
                aria-label="Aumentar quantidade"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>

            {items.length === 0 && (
              <p className="text-center text-sm text-muted-foreground">
                Produto adicionado. Fechando...
              </p>
            )}
          </div>
        ) : isCombinationUnavailable && storeSettings?.enableStockAlertNotification !== false ? (
          <button
            type="button"
            onClick={() => setShowNotificationModal(true)}
            className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl py-3 text-xs font-bold impact:h-12 impact:rounded-[3px] impact:font-extrabold impact:uppercase impact:tracking-wide text-white shadow-sm transition-colors" style={{ backgroundColor: '#ea580c' }} onMouseOver={e => (e.currentTarget.style.backgroundColor='#c2410c')} onMouseOut={e => (e.currentTarget.style.backgroundColor='#ea580c')}
          >
            <BellRing className="h-4 w-4" />
            Avise-me quando chegar
          </button>
        ) : (
          <button
            type="button"
            onClick={handleBuy}
            disabled={!canAddToCart}
            className={`mt-6 flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-bold impact:h-12 impact:rounded-[3px] impact:font-extrabold impact:uppercase impact:tracking-wide ${
              canAddToCart
                ? "bg-primary text-primary-foreground"
                : "bg-muted text-muted-foreground cursor-not-allowed"
            }`}
          >
            <ShoppingCart className="h-4 w-4" />
            {isCombinationUnavailable
              ? "Esgotado"
              : !allSelected
                ? "Selecione as variações"
                : customConfirmLabel || (isComboStep ? "Confirmar opção" : "Comprar")}
          </button>
        )}
      </div>

      {showNotificationModal && (
        <StockNotificationModal
          isOpen={showNotificationModal}
          onClose={() => setShowNotificationModal(false)}
          productId={product.id}
          productTitle={product.name}
          variationName={Object.values(selections).join(" / ") || null}
        />
      )}
    </div>,
    document.body
  );
};

export default ProductVariationModal;
