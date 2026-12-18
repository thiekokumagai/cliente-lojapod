import { useState, useEffect, useRef, useCallback } from "react";
import ProductCard from "./ProductCard";
import MenuExpressProductCard from "./MenuExpressProductCard";
import UrbanProductCard from "./UrbanProductCard";
import { Package } from "lucide-react";
import { useCart } from "@/contexts/CartContext";
import { useProducts, useCategories } from "@/hooks/useProducts";
import { useStoreSettings } from "@/hooks/useStoreSettings";
import { matchesProductSearch } from "@/utils/search";
import { sortProducts } from "@/utils/sortProducts";
import { useCategoryScrollSpyEnabled } from "@/hooks/useCategoryScrollSpy";
import { cn } from "@/lib/utils";
import { isImpactTemplate } from "@/lib/store-template";
import ImpactSectionHeader from "@/components/impact/ImpactSectionHeader";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const ITEMS_PER_PAGE = 12;

const AllProductsSection = () => {
  const {
    selectedCategory,
    selectedCategoryId,
    searchTerm,
    selectedNicotineStrength,
    selectedVariationFilters,
    sortOption,
    setSortOption,
  } = useCart();
  const { data: settings } = useStoreSettings();
  const { data: allProducts = [], isLoading } = useProducts(selectedCategoryId);
  const { data: apiCategories = [] } = useCategories();
  const isMenuExpress = settings?.templateId === "menu-express";
  const isUrban = settings?.templateId === "urban" || settings?.templateId === "podify";
  // Menu que acompanha a rolagem (Menu Express + admin ordenando por categoria): precisa da lista inteira
  const isScrollSpyMode = useCategoryScrollSpyEnabled();
  const normalizedSearch = searchTerm.trim().toLowerCase();
  const [visibleCount, setVisibleCount] = useState(() => {
    const saved = sessionStorage.getItem("store_visible_count");
    return saved ? parseInt(saved, 10) : ITEMS_PER_PAGE;
  });

  const defaultSort = settings?.defaultProductSort || "newest";
  const userChangedSortRef = useRef(false);
  const loaderRef = useRef<HTMLDivElement>(null);

  // Sincroniza a ordenação padrão caso o admin altere ou quando as configurações forem carregadas
  useEffect(() => {
    if (!userChangedSortRef.current && settings?.defaultProductSort) {
      setSortOption(settings.defaultProductSort);
    }
  }, [settings?.defaultProductSort, setSortOption]);

  const handleSortChange = (newSort: string) => {
    userChangedSortRef.current = true;
    setSortOption(newSort);
  };

  const prevFiltersRef = useRef({ selectedCategory, searchTerm, selectedNicotineStrength });

  useEffect(() => {
    setVisibleCount(ITEMS_PER_PAGE);
  }, [sortOption]);

  const isProductInPromo = (p: (typeof allProducts)[0]) =>
    Boolean(p.isPromo || (p.oldPrice !== undefined && p.oldPrice > 0 && p.price < p.oldPrice));

  const filteredProducts = allProducts
    .filter((p) => !isProductInPromo(p))
    .filter((product) => {
      const groups =
        product.variationGroups && product.variationGroups.length > 0
          ? product.variationGroups
          : product.variationGroup
            ? [product.variationGroup]
            : [];

      const allowsNotification =
        settings?.enableStockAlertNotification !== false;

      const hasAvailableVariations =
        groups.length > 0
          ? groups.some((group) => group.options.some((option) => option.available))
          : (product.stock ?? 0) > 0;

      // Se o produto/combo estiver sem estoque ou sem variação disponível,
      // ele só deve ser exibido se a loja permitir a notificação "Avise-me quando chegar"
      const isAvailableOrNotifiable =
        product.isCombo
          ? (product.stock ?? 0) > 0 || allowsNotification
          : hasAvailableVariations || allowsNotification;

      const matchesSearch = matchesProductSearch(searchTerm, product);

      const activeFilters =
        selectedVariationFilters.length > 0
          ? selectedVariationFilters
          : selectedNicotineStrength
            ? [selectedNicotineStrength]
            : [];

      const matchesNicotine =
        activeFilters.length > 0
          ? activeFilters.every((filterOption) =>
              groups.some((group) =>
                group.options.some(
                  (option) =>
                    (allowsNotification || option.available) &&
                    option.label === filterOption
                )
              )
            )
          : true;

      return isAvailableOrNotifiable && matchesSearch && matchesNicotine;
    });

  const sortedProducts = sortProducts(filteredProducts, sortOption, apiCategories);

  // Reset visible count ONLY when filters ACTUALLY change
  useEffect(() => {
    const prev = prevFiltersRef.current;
    if (
      prev.selectedCategory !== selectedCategory ||
      prev.searchTerm !== searchTerm ||
      prev.selectedNicotineStrength !== selectedNicotineStrength
    ) {
      setVisibleCount(ITEMS_PER_PAGE);
      sessionStorage.setItem("store_visible_count", ITEMS_PER_PAGE.toString());
      prevFiltersRef.current = { selectedCategory, searchTerm, selectedNicotineStrength };

      // Reset to default sort when filters are cleared
      if (!selectedCategory && !searchTerm && !selectedNicotineStrength) {
        userChangedSortRef.current = false;
        setSortOption(defaultSort);
      }
    }
  }, [selectedCategory, searchTerm, selectedNicotineStrength, defaultSort]);

  // No modo scroll-spy mostra tudo de uma vez, para o toque conseguir pular até categorias do fim
  const effectiveVisibleCount = isScrollSpyMode ? sortedProducts.length : visibleCount;
  const hasMore = effectiveVisibleCount < sortedProducts.length;

  const loadMore = useCallback(() => {
    setVisibleCount((prev) => {
      const next = Math.min(prev + ITEMS_PER_PAGE, sortedProducts.length);
      sessionStorage.setItem("store_visible_count", next.toString());
      return next;
    });
  }, [sortedProducts.length]);

  // Intersection Observer for infinite scroll
  useEffect(() => {
    const loader = loaderRef.current;
    if (!loader || !hasMore) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          loadMore();
        }
      },
      { rootMargin: "400px" }
    );

    observer.observe(loader);
    return () => observer.disconnect();
  }, [loadMore, visibleCount, hasMore]);

  if (isLoading) {
    return (
      <section className="py-24 flex items-center justify-center">
        <div className="flex flex-col items-center gap-4 text-muted-foreground">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-primary border-t-transparent" />
          <p className="text-sm font-medium">Carregando catálogo...</p>
        </div>
      </section>
    );
  }

  if (sortedProducts.length === 0) return null;

  // Se estiver ordenado por categoria (e sem filtro específico de busca ou categoria única)
  const isGroupedByCategory =
    sortOption === "category" &&
    !selectedCategory &&
    !normalizedSearch &&
    !selectedNicotineStrength;

  // Agrupamento por categoria preservando a paginação visível
  const categoryGroups = isGroupedByCategory
    ? (() => {
        // Mapeia na ordem das categorias da API ou como surgem nos produtos
        const groupsMap = new Map<string, { categoryName: string; categoryId?: string; products: typeof sortedProducts }>();

        // Inicializa com as categorias conhecidas para manter a ordem da loja
        apiCategories.forEach((cat) => {
          const catName = cat.nome.trim();
          if (!groupsMap.has(catName)) {
            groupsMap.set(catName, { categoryName: catName, categoryId: cat.id, products: [] });
          }
        });

        // Adiciona produtos aos seus respectivos grupos
        sortedProducts.forEach((product) => {
          const catName = (product.category || "Outros").trim();
          if (!groupsMap.has(catName)) {
            groupsMap.set(catName, { categoryName: catName, categoryId: product.categoryId, products: [] });
          }
          groupsMap.get(catName)!.products.push(product);
        });

        // Retorna apenas grupos que possuem produtos, fatiando até o visibleCount total acumulado
        let count = 0;
        const result: { categoryName: string; categoryId?: string; products: typeof sortedProducts }[] = [];

        for (const group of groupsMap.values()) {
          if (group.products.length === 0) continue;
          if (count >= effectiveVisibleCount) break;

          const remaining = effectiveVisibleCount - count;
          const slicedProducts = group.products.slice(0, remaining);
          result.push({
            ...group,
            products: slicedProducts,
          });
          count += slicedProducts.length;
        }

        return result;
      })()
    : [];

  const visible = sortedProducts.slice(0, effectiveVisibleCount);

  // Mesmo seletor de ordenação nos dois visuais; no Impacto ele fica na faixa vermelha, com borda forte
  const renderSortSelect = (impact: boolean) => (
    <Select value={sortOption} onValueChange={handleSortChange}>
      <SelectTrigger
        className={cn(
          "w-full h-11 bg-white border-slate-200 rounded-xl focus:ring-primary font-medium text-slate-700",
          impact && "rounded-md border-2 border-foreground text-xs font-extrabold uppercase tracking-wide text-foreground sm:border-transparent",
        )}
      >
        <SelectValue placeholder="Ordenar por" />
      </SelectTrigger>
      <SelectContent className="rounded-xl">
        <SelectItem value="newest" className="font-medium rounded-md">Novidades (Mais recentes)</SelectItem>
        <SelectItem value="category" className="font-medium rounded-md">Categoria</SelectItem>
        <SelectItem value="a-z" className="font-medium rounded-md">Alfabética (A-Z)</SelectItem>
        <SelectItem value="z-a" className="font-medium rounded-md">Alfabética (Z-A)</SelectItem>
        <SelectItem value="lowest-price" className="font-medium rounded-md">Menor Preço</SelectItem>
        <SelectItem value="highest-price" className="font-medium rounded-md">Maior Preço</SelectItem>
        <SelectItem value="default" className="font-medium rounded-md">Mais Vendidos</SelectItem>
      </SelectContent>
    </Select>
  );

  const isImpact = isImpactTemplate(settings?.templateId);
  const productsTitle =
    normalizedSearch || selectedNicotineStrength
      ? "Resultados encontrados"
      : selectedCategory
        ? selectedCategory
        : isGroupedByCategory
          ? "Cardápio por Categorias"
          : "Todos os Produtos";

  return (
    <section id="produtos" className={isUrban ? "py-6 md:py-10" : "py-12 md:py-16"}>
      <div className={cn(isUrban ? "w-full px-0" : "mx-auto max-w-7xl px-4 md:px-8")}>
        {isImpact && (
          <ImpactSectionHeader
            icon={Package}
            title={productsTitle}
            actions={<div className="hidden w-[200px] sm:block">{renderSortSelect(true)}</div>}
          />
        )}
        {isImpact && <div className="mt-3 sm:hidden">{renderSortSelect(true)}</div>}
        <div className={cn("flex flex-col sm:flex-row sm:items-center justify-between gap-4", isImpact && "hidden")}>
          <div className="flex items-center gap-3">
            <Package className="h-6 w-6 text-primary" />
            <h2 className="font-display text-2xl font-bold text-foreground md:text-3xl">
              {normalizedSearch || selectedNicotineStrength
                ? "Resultados encontrados"
                : selectedCategory
                  ? selectedCategory
                  : isGroupedByCategory
                    ? "Cardápio por Categorias"
                    : "Todos os Produtos"}
            </h2>
          </div>
          
          <div className="w-full sm:w-[200px]">
            {!isImpact && renderSortSelect(false)}
          </div>
        </div>

        {/* Exibição dos Produtos */}
        {isGroupedByCategory ? (
          <div className="mt-8 space-y-10">
            {categoryGroups.map((group) => (
              <div
                key={group.categoryName}
                id={`categoria-${group.categoryName}`}
                data-category-group={group.categoryId || group.categoryName}
                className="scroll-mt-28 space-y-4"
              >
                {/* Título da Categoria */}
                <div className="flex items-center gap-2 border-b border-border/60 pb-2 impact:border-b-0 impact:border-l-4 impact:border-primary impact:pb-0 impact:pl-3">
                  <h3 className="font-display text-xl font-bold tracking-tight text-foreground md:text-2xl impact:font-impact impact:text-2xl impact:font-normal impact:uppercase impact:leading-[1.15] impact:tracking-wide md:impact:text-3xl">
                    {group.categoryName}
                  </h3>
                </div>

                {/* Grid de Produtos da Categoria */}
                <div
                  className={cn(
                    "grid gap-3.5",
                    isUrban
                      ? "grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4"
                      : isMenuExpress
                        ? "grid-cols-1 gap-5 md:grid-cols-2 md:gap-5"
                        : "grid-cols-2 sm:grid-cols-3 md:grid-cols-4 md:gap-4"
                  )}
                >
                  {group.products.map((product, i) =>
                    isUrban ? (
                      <UrbanProductCard
                        key={product.id}
                        product={product}
                        isBestSeller={Boolean(product.isBestSeller)}
                      />
                    ) : isMenuExpress ? (
                      <MenuExpressProductCard
                        key={product.id}
                        product={product}
                        isBestSeller={Boolean(product.isBestSeller)}
                      />
                    ) : (
                      <ProductCard
                        key={product.id}
                        product={product}
                        index={i}
                        isBestSeller={Boolean(product.isBestSeller)}
                      />
                    )
                  )}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div
            className={cn(
              "mt-8 grid gap-3.5",
              isUrban
                ? "grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4"
                : isMenuExpress
                  ? "grid-cols-1 gap-5 md:grid-cols-2 md:gap-5"
                  : "grid-cols-2 sm:grid-cols-3 md:grid-cols-4 md:gap-4"
            )}
          >
            {visible.map((product, i) =>
              isUrban ? (
                <UrbanProductCard
                  key={product.id}
                  product={product}
                  isBestSeller={Boolean(product.isBestSeller)}
                />
              ) : isMenuExpress ? (
                <MenuExpressProductCard
                  key={product.id}
                  product={product}
                  isBestSeller={Boolean(product.isBestSeller)}
                />
              ) : (
                <ProductCard
                  key={product.id}
                  product={product}
                  index={i}
                  isBestSeller={Boolean(product.isBestSeller)}
                />
              )
            )}
          </div>
        )}

        {hasMore && (
          <div ref={loaderRef} className="flex justify-center py-8">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
          </div>
        )}
      </div>
    </section>
  );
};

export default AllProductsSection;
