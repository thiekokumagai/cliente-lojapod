import { X, Package, ChevronRight } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useCart } from "@/contexts/CartContext";
import { useCategories } from "@/hooks/useProducts";
import { cn } from "@/lib/utils";
import { useIsImpactTemplate } from "@/lib/store-template";

interface CategoriesMenuProps {
  open: boolean;
  onClose: () => void;
}

const CategoriesMenu = ({ open, onClose }: CategoriesMenuProps) => {
  const navigate = useNavigate();
  const isImpact = useIsImpactTemplate();
  const { selectedCategory, setSelectedCategory, setSelectedNicotineStrength } = useCart();
  const { data: apiCategories = [] } = useCategories();

  const categories = apiCategories.map((cat) => ({
    id: cat.id,
    name: cat.nome.trim(),
    image: cat.imagem || "",
  }));

  if (!open) return null;

  const scrollToProducts = () => {
    requestAnimationFrame(() => {
      const target = document.getElementById("produtos") || document.getElementById("promocoes");
      if (target) {
        target.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    });
  };

  const menuPanel = (
    <aside className="h-full w-[88%] max-w-sm overflow-y-auto bg-background impact:overscroll-contain shadow-2xl">
      <div className="flex items-center justify-between border-b border-border px-5 py-5 impact:relative impact:overflow-hidden impact:border-b-0 impact:bg-primary impact:text-primary-foreground">
        {isImpact && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-[0.08] [background-image:repeating-linear-gradient(-45deg,#fff_0_2px,transparent_2px_14px)]"
          />
        )}
        <h2 className="text-2xl font-semibold text-foreground impact:relative impact:font-impact impact:text-4xl impact:font-normal impact:uppercase impact:leading-[1.15] impact:tracking-wide impact:text-primary-foreground">Categorias</h2>
        <button
          type="button"
          onClick={onClose}
          className="rounded-full p-2 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground impact:relative impact:flex impact:h-10 impact:w-10 impact:items-center impact:justify-center impact:rounded-md impact:bg-white/15 impact:p-0 impact:text-primary-foreground impact:hover:bg-white/25 impact:hover:text-primary-foreground"
          aria-label="Fechar"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className={isImpact ? "divide-y divide-border-subtle" : "space-y-2 p-3"}>
        {categories.map((category) => {
          const isActive = selectedCategory === category.name;

          return (
            <button
              key={category.id}
              type="button"
              onClick={() => {
                setSelectedCategory(category.name, category.id);
                if (category.name !== "NicSalt") {
                  setSelectedNicotineStrength(null);
                }
                onClose();
                if (window.location.pathname !== "/") {
                  navigate("/#produtos");
                  setTimeout(scrollToProducts, 50);
                  return;
                }
                scrollToProducts();
              }}
              className={cn(
                "group flex w-full items-center gap-4 rounded-2xl px-4 py-4 text-left transition-colors impact:rounded-none impact:border-l-4 impact:py-3",
                isActive
                  ? "bg-secondary impact:border-l-primary impact:bg-primary/5"
                  : "hover:bg-secondary/70 impact:border-l-transparent impact:hover:border-l-foreground impact:hover:bg-muted",
              )}
            >
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white shadow-sm overflow-hidden border border-border impact:h-14 impact:w-14 impact:rounded-md impact:border-0 impact:shadow-card">
                {category.image ? (
                  <img
                    src={category.image}
                    alt={category.name}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <Package className="h-5 w-5 text-muted-foreground" />
                )}
              </div>
              <span
                className={cn(
                  "text-lg font-medium impact:flex-1 impact:font-impact impact:text-2xl impact:font-normal impact:uppercase impact:leading-[1.15] impact:tracking-wide",
                  isActive ? "text-primary" : "text-muted-foreground impact:text-foreground",
                )}
              >
                {category.name}
              </span>
              {isImpact && (
                <ChevronRight
                  className={cn("h-5 w-5 shrink-0", isActive ? "text-primary" : "text-muted-foreground")}
                  aria-hidden="true"
                />
              )}
            </button>
          );
        })}
      </div>
    </aside>
  );

  const backdrop = (
    <button
      type="button"
      aria-label="Fechar menu de categorias"
      className="flex-1 bg-black/30 backdrop-blur-sm"
      onClick={onClose}
    />
  );

  return (
    <>
      <div className="fixed inset-0 z-[75] flex justify-start md:hidden">
        {menuPanel}
        {backdrop}
      </div>

      <div className="fixed inset-0 z-[75] hidden md:flex md:justify-end">
        {backdrop}
        {menuPanel}
      </div>
    </>
  );
};

export default CategoriesMenu;
