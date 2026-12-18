import { memo, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { CheckCircle2, Minus, Plus, ShoppingCart, BellRing } from "lucide-react";
import type { Product } from "@/data/products";
import { useCart } from "@/contexts/CartContext";
import ProductVariationModal from "@/components/ProductVariationModal";
import ProductDetailsModal from "@/components/ProductDetailsModal";
import { StockNotificationModal } from "@/components/StockNotificationModal";
import { useStoreSettings } from "@/hooks/useStoreSettings";
import { isImpactTemplate } from "@/lib/store-template";
import ServesIndicator from "@/components/product/ServesIndicator";
import { useIsMobile } from "@/hooks/use-mobile";
import { useComboVariationFlow } from "@/hooks/useComboVariationFlow";
import seloMaisVendido from "@/assets/seloMaisVendido.png";
import { getReservedStockInCart, getProductAvailableStock } from "@/utils/cart-stock";
import { isBumpLine } from "@/utils/cart-lines";
import {
  getCustomizationCopy,
  requiresProductDetails,
  supportsCustomization,
} from "@/utils/business-type";
import { getProductPath } from "@/utils/productUrl";


interface ProductCardProps {
  product: Product;
  index?: number;
  priority?: boolean;
  isBestSeller?: boolean;
}

const formatPrice = (price: number) =>
  `R$${price.toFixed(2).replace(".", ",")}`;

const saveScrollPosition = () => {
  if (window.scrollY > 0) {
    sessionStorage.setItem("store_scroll_pos", window.scrollY.toString());
  }
};

const ProductCard = ({ product, index, priority, isBestSeller }: ProductCardProps) => {
  const isMobile = useIsMobile();
  const { data: storeSettings } = useStoreSettings();
  const isImpact = isImpactTemplate(storeSettings?.templateId);
  const { items, addToCart, updateQuantity, removeFromCart } = useCart();
  const [selectedVariation, setSelectedVariation] = useState<string | null>(null);
  const [showVariationModal, setShowVariationModal] = useState(false);
  const [showDetailsModal, setShowDetailsModal] = useState(false);
  const [showNotificationModal, setShowNotificationModal] = useState(false);
  const navigate = useNavigate();
  const productImage = product.image || "";
  // As duas primeiras imagens visíveis na viewport inicial carregam eagerly; o restante só sob demanda
  const isEager = priority !== undefined ? priority : (index !== undefined && index < 2);

  const {
    startComboFlow,
    isStepActive: isComboFlowActive,
    currentProductForModal: comboStepProduct,
    activeCombo,
    currentStepIndex: comboStepIndex,
    totalSteps: comboTotalSteps,
    handleConfirmCurrentStep: handleConfirmComboStep,
    handleCancelComboFlow,
  } = useComboVariationFlow();

  const discountPercentage = useMemo(() => {
    if (product.isPromo && product.oldPrice && product.price < product.oldPrice) {
      return Math.round(((product.oldPrice - product.price) / product.oldPrice) * 100);
    }
    return 0;
  }, [product.isPromo, product.oldPrice, product.price]);

  const allGroups = useMemo(() => {
    return product.variationGroups && product.variationGroups.length > 0
      ? product.variationGroups
      : product.variationGroup
        ? [product.variationGroup]
        : [];
  }, [product.variationGroups, product.variationGroup]);

  const hasVariationGroup = allGroups.length > 0;

  const availableOptions = useMemo(() => {
    return allGroups.flatMap((g) => g.options).filter((o) => o.available);
  }, [allGroups]);

  const isUnavailable = useMemo(() => {
    if (hasVariationGroup) {
      return availableOptions.length === 0;
    }
    return product.stock !== undefined && product.stock <= 0;
  }, [hasVariationGroup, availableOptions.length, product.stock]);

  const cartItem = items.find(
    (item) => item.product.id === product.id && item.selectedVariation === undefined && !isBumpLine(item)
  );
  const quantityInCart = cartItem?.quantity ?? 0;

  const comboItemsInCart = useMemo(
    () =>
      items.filter(
        (item) =>
          !isBumpLine(item) &&
          (item.product.id === product.id ||
            (product.isCombo && item.product.comboId === product.id))
      ),
    [items, product.id, product.isCombo]
  );
  const comboQuantityInCart = comboItemsInCart.reduce(
    (total, item) => total + item.quantity,
    0
  );
  const isComboInCart = product.isCombo && comboQuantityInCart > 0;

  const variationItemsInCart = useMemo(
    () =>
      items.filter(
        (item) =>
          item.product.id === product.id && item.selectedVariation !== undefined && !isBumpLine(item)
      ),
    [items, product.id]
  );

  const hasVariationInCart = variationItemsInCart.length > 0;
  const variationQuantityInCart = variationItemsInCart.reduce(
    (total, item) => total + item.quantity,
    0
  );

  const customItemsInCart = useMemo(
    () => items.filter((item) => item.product.id === product.id && item.isCustomized),
    [items, product.id]
  );
  const customQuantityInCart = customItemsInCart.reduce((total, item) => total + item.quantity, 0);
  const canCustomize = requiresProductDetails(product, storeSettings?.businessType);
  const customizationCopy = getCustomizationCopy(storeSettings?.businessType);
  const isFoodStore = supportsCustomization(storeSettings?.businessType);

  const handleBuy = () => {
    if (product.isCombo) {
      startComboFlow(product);
      return;
    }

    if (canCustomize) {
      navigate(getProductPath(product));
      return;
    }

    if (hasVariationGroup) {
      setSelectedVariation(null);
      setShowVariationModal(true);
      return;
    }

    addToCart(product);
  };

  const handleConfirmVariation = () => {
    if (!selectedVariation) return;

    addToCart({ product, selectedVariation });
    setShowVariationModal(false);
  };

  const handleDecrease = () => {
    if (!cartItem) return;

    if (cartItem.quantity <= 1) {
      removeFromCart(product.id);
      return;
    }

    updateQuantity(product.id, cartItem.quantity - 1);
  };

  const handleDecreaseCombo = () => {
    if (comboItemsInCart.length === 0) return;
    const lastItem = comboItemsInCart[comboItemsInCart.length - 1];
    if (lastItem.quantity <= 1) {
      removeFromCart(lastItem.product.id, lastItem.selectedVariation);
    } else {
      updateQuantity(lastItem.product.id, lastItem.quantity - 1, lastItem.selectedVariation);
    }
  };

  const handleIncreaseCombo = () => {
    if (isAtLimit) return;
    if (comboItemsInCart.length > 0) {
      const lastItem = comboItemsInCart[comboItemsInCart.length - 1];
      updateQuantity(lastItem.product.id, lastItem.quantity + 1, lastItem.selectedVariation);
    } else {
      handleBuy();
    }
  };

  const handleIncrease = () => {
    if (hasVariationGroup) {
      setSelectedVariation(null);
      setShowVariationModal(true);
      return;
    }

    if (cartItem) {
      const reserved = getReservedStockInCart(items, product.id);
      const available = getProductAvailableStock(product);
      if (available !== null && reserved >= available) return;
      updateQuantity(product.id, cartItem.quantity + 1);
      return;
    }

    addToCart(product);
  };

  const isAtLimit = useMemo(() => {
    if (product.isCombo) {
      const comboComponents = product.comboItems || [];
      return comboComponents.some((ci) => {
        const compStock = ci.componentProduct
          ? getProductAvailableStock(ci.componentProduct, ci.variation)
          : null;
        if (compStock === null) return false;
        const reserved = getReservedStockInCart(items, ci.productId, ci.variation);
        return reserved + (ci.quantity || 1) > compStock;
      });
    }

    if (!cartItem) return false;
    const reserved = getReservedStockInCart(items, product.id);
    const available = getProductAvailableStock(product);
    return available !== null ? reserved >= available : false;
  }, [items, product, cartItem]);

  const cardContent = (
    <>
      <div className="relative aspect-square w-full overflow-hidden rounded-xl bg-surface-subtle impact:rounded-[2px] impact:bg-muted">
        {isUnavailable ? (
          <span className="absolute top-2 left-2 z-10 inline-flex items-center px-2 py-0.5 rounded-md bg-rose-600 impact:left-0 impact:rounded-none impact:rounded-r-[2px] impact:bg-foreground text-white text-[10px] sm:text-[11px] font-black uppercase tracking-wider shadow-sm">
            Esgotado
          </span>
        ) : isBestSeller ? (
          <img
            src={seloMaisVendido}
            alt="Selo Mais Vendido"
            width={40}
            height={40}
            decoding="async"
            className="absolute left-2 top-2 z-10 h-10 w-10 object-contain drop-shadow-sm transition-transform [@media(hover:hover)]:group-hover:scale-105 pointer-events-none"
          />
        ) : null}
        {discountPercentage > 0 && !isUnavailable && (
          <span className="absolute right-2 top-2 z-10 rounded-full bg-[#DE2839] px-2 py-0.5 text-[10px] font-bold text-white shadow-xs pointer-events-none impact:right-0 impact:top-0 impact:rounded-none impact:rounded-bl-md impact:bg-primary impact:pb-1 impact:pt-0.5 impact:font-impact impact:text-lg impact:font-normal impact:leading-none impact:tracking-wide impact:text-primary-foreground impact:shadow-none sm:impact:text-xl">
            -{discountPercentage}%
          </span>
        )}
        {productImage ? (
          <img
            src={productImage}
            alt={product.name}
            width={400}
            height={400}
            loading={isEager ? "eager" : "lazy"}
            decoding="async"
            className="h-full w-full object-cover transition-transform duration-300 [@media(hover:hover)]:group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-secondary text-muted-foreground">
            Sem imagem
          </div>
        )}
        {isImpact && <div className="pointer-events-none absolute inset-0 rounded-[inherit] ring-1 ring-inset ring-black/10" />}
      </div>

      <div className="impact:px-1 sm:impact:px-0">
        <p className="mt-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground impact:mt-2.5 impact:text-[10px] impact:font-extrabold impact:tracking-[0.14em] impact:text-primary sm:impact:mt-3 sm:impact:text-[11px]">
          {product.category}
        </p>
        <h3 className="mt-1 font-display text-base font-semibold leading-tight text-foreground line-clamp-2 impact:mt-0.5 impact:text-[15px] impact:font-bold impact:leading-snug sm:impact:mt-1 sm:impact:text-base sm:impact:leading-tight">
          {product.name}
        </h3>
      </div>
      <ServesIndicator servesCount={product.servesCount} servesLabel={product.servesLabel} show={isFoodStore} size="sm" className="mt-1.5" />
    </>
  );

  return (
    <>
      <div className="group relative flex flex-col justify-between w-full h-full overflow-hidden rounded-2xl bg-card p-4 transition-shadow [@media(hover:hover)]:hover:shadow-md border border-border impact:rounded-md impact:border-black/5 impact:p-2 impact:shadow-card impact:transition-[transform,box-shadow] impact:duration-200 sm:impact:p-2.5 [@media(hover:hover)]:impact:hover:-translate-y-1 [@media(hover:hover)]:impact:hover:shadow-card-hover">
        <div className="impact:flex impact:flex-1 impact:flex-col">
          {isMobile ? (
            <button
              type="button"
              onClick={() => {
                window.history.pushState({}, '', getProductPath(product));
                setShowDetailsModal(true);
              }}
              className="block cursor-pointer text-left w-full"
            >
              {cardContent}
            </button>
          ) : (
            <Link
              to={getProductPath(product)}
              onClick={saveScrollPosition}
              className="block cursor-pointer text-left w-full"
            >
              {cardContent}
            </Link>
          )}

          {allGroups.length > 0 && ((storeSettings?.showVariationsOnCard !== false) || hasVariationInCart) && (
            <div className="mt-3 space-y-2">
              {storeSettings?.showVariationsOnCard !== false && allGroups.map((group) => (
                <div key={group.name}>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    {group.name}
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {group.options.map((option) => (
                      <span
                        key={option.label}
                        className={`rounded-full border px-2.5 py-1 text-[11px] font-medium impact:rounded-[3px] impact:px-2 impact:py-0.5 impact:font-bold ${
                          option.available
                            ? "border-border text-foreground"
                            : "border-border text-muted-foreground line-through opacity-60"
                        }`}
                      >
                        {option.label}
                      </span>
                    ))}
                  </div>
                </div>
              ))}

              {hasVariationInCart && (
                <div className="mt-3 flex items-center gap-1.5 rounded-lg bg-primary/10 px-2.5 py-2 text-xs font-medium text-primary impact:rounded-[3px] impact:font-bold">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>
                    Adicionado ao carrinho ({variationQuantityInCart} {variationQuantityInCart === 1 ? "item" : "itens"})
                  </span>
                </div>
              )}
            </div>
          )}

          {isComboInCart && (
            <div className="mt-3 flex items-center gap-1.5 rounded-lg bg-primary/10 px-2.5 py-2 text-xs font-medium text-primary impact:rounded-[3px] impact:font-bold">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>
                Adicionado ao carrinho ({comboQuantityInCart} {comboQuantityInCart === 1 ? "item" : "itens"})
              </span>
            </div>
          )}
        </div>

        <div className="mt-4 min-h-[62px] impact:mt-auto impact:min-h-[56px] impact:px-1 impact:pt-3 impact:tabular-nums sm:impact:min-h-[62px] sm:impact:px-0 sm:impact:pt-4">
          {product.oldPrice && (
            <span className="block text-xs text-muted-foreground line-through impact:font-medium">
              {formatPrice(product.oldPrice)}
            </span>
          )}
          <div className="flex items-baseline gap-1.5 flex-wrap">
            <p
              className="text-lg font-bold leading-tight impact:font-impact impact:text-[26px] impact:font-normal impact:leading-none impact:tracking-wide impact:text-foreground sm:impact:text-[30px]"
              style={isImpact ? undefined : { color: "var(--price-color, var(--primary-custom, #dc2626))" }}
            >
              {formatPrice(product.price)}
            </p>
            {product.isPromo && (
              <span className="text-xs font-semibold text-primary impact:rounded-[2px] impact:bg-primary impact:px-1.5 impact:py-0.5 impact:text-[10px] impact:font-black impact:uppercase impact:tracking-wider impact:text-primary-foreground">
                no PIX
              </span>
            )}
          </div>
        </div>

        {product.isCombo ? (
          (product.stock ?? 0) <= 0 ? (
            storeSettings?.enableStockAlertNotification !== false ? (
              <button
                type="button"
                onClick={() => setShowNotificationModal(true)}
                className="mt-2 flex h-12 w-full items-center justify-center gap-2 rounded-xl px-4 text-xs font-semibold impact:rounded-[3px] impact:text-[13px] impact:font-extrabold impact:uppercase impact:tracking-wide text-white shadow-xs transition-colors bg-[#ea580c] [@media(hover:hover)]:hover:bg-[#c2410c] active:bg-[#9a3412]"
              >
                <BellRing className="h-4 w-4" />
                Avise-me quando chegar
              </button>
            ) : (
              <button
                type="button"
                disabled
                className="mt-2 flex h-12 w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold impact:rounded-[3px] impact:text-[13px] impact:font-extrabold impact:uppercase impact:tracking-wide bg-muted text-muted-foreground cursor-not-allowed"
              >
                Esgotado
              </button>
            )
          ) : isComboInCart ? (
            <div className="mt-2 flex h-12 items-center justify-between rounded-xl bg-primary px-4 text-primary-foreground impact:h-11 impact:rounded-[3px] impact:bg-foreground impact:px-2 impact:tabular-nums sm:impact:h-12 sm:impact:px-3">
              <button
                type="button"
                onClick={handleDecreaseCombo}
                className="flex h-7 w-7 items-center justify-center rounded-full bg-primary-foreground/20 impact:h-8 impact:w-8 impact:rounded-[2px] impact:bg-primary-foreground/15"
                aria-label="Diminuir quantidade do combo"
              >
                <Minus className="h-4 w-4" />
              </button>

              <span className="text-base font-semibold impact:font-impact impact:text-xl impact:font-normal impact:leading-none">{comboQuantityInCart}</span>

              <button
                type="button"
                disabled={isAtLimit}
                onClick={handleIncreaseCombo}
                className={`flex h-7 w-7 items-center justify-center rounded-full impact:h-8 impact:w-8 impact:rounded-[2px] ${isAtLimit ? "bg-muted/40 text-muted-foreground opacity-50 cursor-not-allowed" : "bg-primary-foreground/20"}`}
                aria-label="Aumentar quantidade do combo"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleBuy}
              className="mt-2 flex h-12 w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold impact:h-11 impact:gap-1.5 impact:rounded-[3px] impact:px-3 impact:text-[13px] impact:font-extrabold impact:uppercase impact:tracking-wide impact:transition-colors sm:impact:h-12 sm:impact:text-sm bg-primary text-primary-foreground [@media(hover:hover)]:impact:hover:bg-foreground"
            >
              <ShoppingCart className="h-4 w-4" />
              Comprar Combo
            </button>
          )
        ) : isUnavailable ? (
          storeSettings?.enableStockAlertNotification !== false ? (
            <button
              type="button"
              onClick={() => setShowNotificationModal(true)}
              className="mt-2 flex h-12 w-full items-center justify-center gap-2 rounded-xl px-4 text-xs font-semibold impact:rounded-[3px] impact:text-[13px] impact:font-extrabold impact:uppercase impact:tracking-wide text-white shadow-xs transition-colors bg-[#ea580c] [@media(hover:hover)]:hover:bg-[#c2410c] active:bg-[#9a3412]"
            >
              <BellRing className="h-4 w-4" />
              Avise-me quando chegar
            </button>
          ) : (
            <button
              type="button"
              disabled
              className="mt-2 flex h-12 w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold impact:rounded-[3px] impact:text-[13px] impact:font-extrabold impact:uppercase impact:tracking-wide bg-muted text-muted-foreground cursor-not-allowed"
            >
              Esgotado
            </button>
          )
        ) : canCustomize ? (
          <button
            type="button"
            onClick={handleBuy}
            className="mt-2 flex h-12 w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold impact:h-11 impact:gap-1.5 impact:rounded-[3px] impact:px-3 impact:text-[13px] impact:font-extrabold impact:uppercase impact:tracking-wide impact:transition-colors sm:impact:h-12 sm:impact:text-sm bg-primary text-primary-foreground [@media(hover:hover)]:impact:hover:bg-foreground"
          >
            <ShoppingCart className="h-4 w-4" />
            {customQuantityInCart > 0
              ? customizationCopy.buttonRepeatLabel
              : customizationCopy.buttonLabel}
          </button>
        ) : hasVariationGroup ? (
          <button
            type="button"
            onClick={handleBuy}
            className="mt-2 flex h-12 w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold impact:h-11 impact:gap-1.5 impact:rounded-[3px] impact:px-3 impact:text-[13px] impact:font-extrabold impact:uppercase impact:tracking-wide impact:transition-colors sm:impact:h-12 sm:impact:text-sm bg-primary text-primary-foreground [@media(hover:hover)]:impact:hover:bg-foreground"
          >
            <ShoppingCart className="h-4 w-4" />
            {hasVariationInCart ? "Adicionar mais" : "Comprar"}
          </button>
        ) : quantityInCart > 0 ? (
          <div className="mt-2 flex h-12 items-center justify-between rounded-xl bg-primary px-4 text-primary-foreground impact:h-11 impact:rounded-[3px] impact:bg-foreground impact:px-2 impact:tabular-nums sm:impact:h-12 sm:impact:px-3">
            <button
              type="button"
              onClick={handleDecrease}
              className="flex h-7 w-7 items-center justify-center rounded-full bg-primary-foreground/20 impact:h-8 impact:w-8 impact:rounded-[2px] impact:bg-primary-foreground/15"
              aria-label="Diminuir quantidade"
            >
              <Minus className="h-4 w-4" />
            </button>

            <span className="text-base font-semibold impact:font-impact impact:text-xl impact:font-normal impact:leading-none">{quantityInCart}</span>

            <button
              type="button"
              disabled={isAtLimit}
              onClick={handleIncrease}
              className={`flex h-7 w-7 items-center justify-center rounded-full impact:h-8 impact:w-8 impact:rounded-[2px] ${isAtLimit ? "bg-muted/40 text-muted-foreground opacity-50 cursor-not-allowed" : "bg-primary-foreground/20"}`}
              aria-label="Aumentar quantidade"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={handleBuy}
            className="mt-2 flex h-12 w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold impact:h-11 impact:gap-1.5 impact:rounded-[3px] impact:px-3 impact:text-[13px] impact:font-extrabold impact:uppercase impact:tracking-wide impact:transition-colors sm:impact:h-12 sm:impact:text-sm bg-primary text-primary-foreground [@media(hover:hover)]:impact:hover:bg-foreground"
          >
            <ShoppingCart className="h-4 w-4" />
            Comprar
          </button>
        )}
        </div>

      {showVariationModal && (
        <ProductVariationModal
          product={product}
          selectedOption={selectedVariation}
          onSelect={setSelectedVariation}
          onClose={() => setShowVariationModal(false)}
          onConfirm={handleConfirmVariation}
        />
      )}
      {isComboFlowActive && comboStepProduct && (
        <ProductVariationModal
          product={comboStepProduct}
          selectedOption={null}
          onSelect={() => {}}
          onClose={handleCancelComboFlow}
          onConfirm={() => {}}
          isComboStep={true}
          customTitle={comboStepProduct.name}
          customSubtitle={`Item ${comboStepIndex + 1} de ${comboTotalSteps} do ${activeCombo?.name || "Combo"}`}
          customConfirmLabel={comboStepIndex + 1 === comboTotalSteps ? "Concluir e Adicionar Combo" : "Avançar Próximo Item"}
          onConfirmVariation={handleConfirmComboStep}
        />
      )}
      {showDetailsModal && (
        <ProductDetailsModal
          product={product}
          onClose={() => {
            window.history.pushState({}, '', '/');
            setShowDetailsModal(false);
          }}
        />
      )}
      {showNotificationModal && (
        <StockNotificationModal
          isOpen={showNotificationModal}
          onClose={() => setShowNotificationModal(false)}
          productId={product.id}
          comboId={product.isCombo ? (product.comboId || product.id) : undefined}
          isCombo={product.isCombo}
          productTitle={product.name}
        />
      )}
    </>
  );
};

export default memo(ProductCard);
