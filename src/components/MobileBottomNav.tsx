import { useLocation } from "react-router-dom";
import { ShoppingBag } from "lucide-react";
import { useCart } from "@/contexts/CartContext";
import { useStoreSettings } from "@/hooks/useStoreSettings";
import { isImpactTemplate } from "@/lib/store-template";
import FreeShippingProgress from "./FreeShippingProgress";

const formatPrice = (price: number) => `R$ ${price.toFixed(2).replace(".", ",")}`;

const MobileBottomNav = () => {
  const location = useLocation();
  const { totalPrice, totalItems, setIsCartOpen } = useCart();
  const { data: settings } = useStoreSettings();

  const isCartRouteVisible = !location.pathname.startsWith("/links") && !location.pathname.startsWith("/checkout");

  if (!isCartRouteVisible || totalItems === 0) return null;

  if (isImpactTemplate(settings?.templateId)) {
    return (
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-[80] px-3 pb-[calc(env(safe-area-inset-bottom)+8px)] md:hidden">
        <button
          type="button"
          onClick={() => setIsCartOpen(true)}
          className="pointer-events-auto mx-auto flex h-14 w-full max-w-md items-center gap-3 rounded-md border-b-[3px] border-primary bg-ink pl-3 pr-2 text-left text-ink-foreground shadow-float [-webkit-tap-highlight-color:transparent] active:scale-[0.99]"
        >
          <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-[3px] bg-white/10">
            <ShoppingBag className="h-5 w-5" aria-hidden="true" />
            <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[11px] font-bold tabular-nums text-primary-foreground ring-2 ring-ink">
              {totalItems}
            </span>
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[11px] font-medium text-ink-foreground/60">
              Subtotal · {totalItems} {totalItems === 1 ? "item" : "itens"}
            </span>
            <span className="block truncate font-impact text-xl leading-none tracking-wide tabular-nums">
              {formatPrice(totalPrice)}
            </span>
          </span>
          <span className="flex h-10 shrink-0 items-center rounded-[3px] bg-primary px-4 text-sm font-extrabold uppercase tracking-wide text-primary-foreground">
            Ver sacola
          </span>
        </button>
      </div>
    );
  }

  return (
    <div className="fixed inset-x-0 bottom-0 z-[80] border-t border-border bg-background px-4 pb-[calc(env(safe-area-inset-bottom)+10px)] pt-3 md:hidden">
      {settings?.templateId === "menu-express" && (
        <FreeShippingProgress className="mx-auto mb-2.5 max-w-md" />
      )}
      <div className="mx-auto flex max-w-md items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setIsCartOpen(true)}
          className="flex w-full items-center justify-between"
        >
          <div className="min-w-0 flex-1 pr-3 text-left">
            <span className="block text-[12px] font-medium text-muted-foreground">Subtotal</span>
            <span className="truncate text-[16px] font-bold leading-tight text-foreground">
              {formatPrice(totalPrice)}
              <span className="ml-1 text-sm font-medium text-muted-foreground">/ {totalItems} {totalItems === 1 ? "item" : "itens"}</span>
            </span>
          </div>
          <div className="flex min-w-[36%] py-2 items-center justify-center rounded-xl bg-primary px-6 text-sm font-bold text-primary-foreground">
            Ver sacola
          </div>
        </button>
      </div>
    </div>
  );
};

export default MobileBottomNav;
