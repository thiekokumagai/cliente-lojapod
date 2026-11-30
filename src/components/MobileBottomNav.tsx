import { useLocation } from "react-router-dom";
import { useCart } from "@/contexts/CartContext";
import { useStoreSettings } from "@/hooks/useStoreSettings";
import FreeShippingProgress from "./FreeShippingProgress";

const formatPrice = (price: number) => `R$ ${price.toFixed(2).replace(".", ",")}`;

const MobileBottomNav = () => {
  const location = useLocation();
  const { totalPrice, totalItems, setIsCartOpen } = useCart();
  const { data: settings } = useStoreSettings();

  const isCartRouteVisible = !location.pathname.startsWith("/links") && !location.pathname.startsWith("/checkout");

  if (!isCartRouteVisible || totalItems === 0) return null;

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
