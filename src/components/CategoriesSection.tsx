import { useRef, useState, useEffect } from "react";
import SearchFilterButton from "@/components/SearchFilterButton";
import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight, LayoutGrid, Search, X } from "lucide-react";
import { useCart } from "@/contexts/CartContext";
import { useCategories } from "@/hooks/useProducts";
import { useStoreSettings } from "@/hooks/useStoreSettings";
import {
  CATEGORY_GROUP_ATTR,
  findCategoryGroupElement,
  getMenuExpressStickyOffset,
  pickActiveCategory,
  useCategoryScrollSpyEnabled,
} from "@/hooks/useCategoryScrollSpy";
import { cn } from "@/lib/utils";
import { isImpactTemplate } from "@/lib/store-template";
import ImpactSectionHeader from "@/components/impact/ImpactSectionHeader";

/** Tempo máximo de pausa do scroll-spy durante a rolagem causada por um toque. */
const PROGRAMMATIC_SCROLL_LOCK_MS = 1000;

const CategoriesSection = () => {
  const {
    selectedCategory,
    searchTerm,
    setSearchTerm,
    selectedNicotineStrength,
    selectedVariationFilters,
    setSelectedCategory,
    setSelectedNicotineStrength,
  } = useCart();

  const { data: apiCategories = [], isLoading } = useCategories();
  const { data: settings } = useStoreSettings();
  const scrollRef = useRef<HTMLDivElement>(null);
  
  const banners = settings?.bannerUrls || [];
  const normalizedSearch = searchTerm.trim();
  const hasBanner = banners.length > 0 && !selectedCategory && !normalizedSearch && !selectedNicotineStrength && selectedVariationFilters.length === 0;
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const categories = apiCategories.map((cat) => ({
    id: cat.id,
    name: cat.nome.trim(),
    image: cat.imagem || "",
  }));

  const updateScrollState = () => {
    const container = scrollRef.current;
    if (!container) return;
    const maxScrollLeft = container.scrollWidth - container.clientWidth;
    setCanScrollLeft(container.scrollLeft > 4);
    setCanScrollRight(container.scrollLeft < maxScrollLeft - 4);
  };

  const sectionRef = useRef<HTMLDivElement>(null);

  // --- Scroll-spy (Menu Express + admin ordenando por categoria) ---
  const isScrollSpyMode = useCategoryScrollSpyEnabled();
  const [activeGroupKey, setActiveGroupKey] = useState<string | null>(null);
  const buttonRefs = useRef(new Map<string, HTMLButtonElement>());
  // Enquanto a página rola por causa de um toque, a categoria tocada fica fixa (evita "piscar")
  const scrollLockRef = useRef<{ key: string; timer: number } | null>(null);

  useEffect(() => {
    if (!isScrollSpyMode) {
      setActiveGroupKey(null);
      return;
    }

    let frame = 0;
    const update = () => {
      frame = 0;
      if (scrollLockRef.current) return;
      const offset = getMenuExpressStickyOffset(sectionRef.current);
      const groups = Array.from(document.querySelectorAll<HTMLElement>(`[${CATEGORY_GROUP_ATTR}]`)).map((el) => ({
        key: el.getAttribute(CATEGORY_GROUP_ATTR) || "",
        top: el.getBoundingClientRect().top,
      }));
      setActiveGroupKey(pickActiveCategory(groups, offset));
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    const releaseLock = () => {
      if (!scrollLockRef.current) return;
      window.clearTimeout(scrollLockRef.current.timer);
      scrollLockRef.current = null;
      update();
    };

    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    window.addEventListener("scrollend", releaseLock);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      window.removeEventListener("scrollend", releaseLock);
      if (scrollLockRef.current) window.clearTimeout(scrollLockRef.current.timer);
      scrollLockRef.current = null;
    };
  }, [isScrollSpyMode]);

  // Centraliza o botão ativo na barra horizontal (sem mexer na rolagem vertical da página)
  useEffect(() => {
    if (!activeGroupKey) return;
    const container = scrollRef.current;
    const button = buttonRefs.current.get(activeGroupKey);
    if (!container || !button) return;
    // Posição medida na tela (não depende de qual elemento é o offsetParent do botão)
    const containerRect = container.getBoundingClientRect();
    const buttonRect = button.getBoundingClientRect();
    const left =
      container.scrollLeft + (buttonRect.left - containerRect.left) - (container.clientWidth - buttonRect.width) / 2;
    container.scrollTo({
      left: Math.max(0, left),
      // Durante a rolagem vertical causada por um toque, move a barra sem animação:
      // dois scrolls suaves ao mesmo tempo podem fazer o navegador cancelar o da página.
      behavior: scrollLockRef.current ? "instant" : "smooth",
    });
  }, [activeGroupKey]);

  const scrollToCategoryGroup = (key: string) => {
    const target = findCategoryGroupElement(key);
    if (!target) return;
    if (scrollLockRef.current) window.clearTimeout(scrollLockRef.current.timer);
    scrollLockRef.current = {
      key,
      // Fallback para navegadores sem o evento "scrollend"
      timer: window.setTimeout(() => {
        scrollLockRef.current = null;
        window.dispatchEvent(new Event("scroll"));
      }, PROGRAMMATIC_SCROLL_LOCK_MS),
    };
    setActiveGroupKey(key);
    const top = target.getBoundingClientRect().top + window.scrollY - getMenuExpressStickyOffset(sectionRef.current);
    window.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
  };

  useEffect(() => {
    updateScrollState();
    const container = scrollRef.current;

    if (container) container.addEventListener("scroll", updateScrollState);
    window.addEventListener("resize", updateScrollState);

    return () => {
      if (container) container.removeEventListener("scroll", updateScrollState);
      window.removeEventListener("resize", updateScrollState);
    };
  }, [apiCategories]);

  const handleCategoryChange = (category: string, categoryId: string, isActive: boolean) => {
    // Modo scroll-spy: o toque rola até a categoria, sem filtrar o cardápio
    if (isScrollSpyMode) {
      scrollToCategoryGroup(categoryId || category);
      return;
    }

    if (isActive) {
      setSelectedCategory(null);
    } else {
      setSelectedCategory(category, categoryId);
    }
    setSelectedNicotineStrength(null);

    // No tema menu express ou classic, quando trocar de categoria sobe a página suavemente até o catálogo
    // Aguarda o re-render (seções de destaque/promo podem surgir ou sumir com a nova categoria)
    // e rola até a primeira seção visível: destaques → promoções → todos os produtos.
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        const target =
          document.getElementById("destaques") ||
          document.getElementById("promocoes") ||
          document.getElementById("produtos");
        if (!target) {
          window.scrollTo({ top: 0, behavior: "smooth" });
          return;
        }
        // No Menu Express a barra de horário e a de categorias ficam fixas: desconta as duas
        const stickyOffset =
          settings?.templateId === "menu-express"
            ? (sectionRef.current?.offsetHeight ?? 0) +
              ((document.querySelector("[data-store-hours-bar]") as HTMLElement | null)?.offsetHeight ?? 0)
            : 0;
        const top = target.getBoundingClientRect().top + window.scrollY - stickyOffset;
        window.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
      });
    });
  };

  const scrollByAmount = (direction: "left" | "right") => {
    const container = scrollRef.current;
    if (!container) return;
    const amount = Math.min(isImpactTemplate(settings?.templateId) ? 480 : 320, container.clientWidth * 0.75);
    container.scrollBy({
      left: direction === "left" ? -amount : amount,
      behavior: "smooth",
    });
  };

  const isMenuExpress = settings?.templateId === "menu-express";
  const isImpact = isImpactTemplate(settings?.templateId);

  const clearCategoryFilter = () => {
    setSelectedCategory(null);
    setSelectedNicotineStrength(null);
  };

  if (isImpact) {
    const arrowClass =
      "flex h-9 w-9 items-center justify-center rounded-md bg-background text-foreground transition-opacity disabled:cursor-default disabled:opacity-40";

    return (
      <section
        ref={sectionRef}
        id="categorias"
        className={cn("pb-2 pt-8 md:pt-12", !hasBanner && "pt-4 md:pt-10")}
      >
        <div className="mx-auto max-w-7xl px-4 md:px-8">
          <ImpactSectionHeader
            title="Categorias"
            icon={LayoutGrid}
            actions={
              <>
                {selectedCategory && (
                  <button
                    type="button"
                    onClick={clearCategoryFilter}
                    className="flex h-9 items-center gap-1.5 rounded-md bg-background px-3 text-xs font-black uppercase tracking-wide text-primary"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                    Limpar filtro
                  </button>
                )}
                <div className="hidden items-center gap-1.5 md:flex">
                  <button
                    type="button"
                    onClick={() => scrollByAmount("left")}
                    disabled={!canScrollLeft}
                    aria-label="Ver categorias anteriores"
                    className={arrowClass}
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => scrollByAmount("right")}
                    disabled={!canScrollRight}
                    aria-label="Ver próximas categorias"
                    className={arrowClass}
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                </div>
              </>
            }
          />

          <div
            ref={scrollRef}
            className="rail -mx-4 mt-5 overflow-x-auto scroll-smooth px-4 scroll-px-4 md:mx-0 md:px-0 md:scroll-px-0"
          >
            <div className="flex min-w-max items-start gap-3 pb-3 pt-1 md:gap-4">
              {isLoading
                ? Array.from({ length: 8 }).map((_, i) => (
                    <div key={i} className="flex w-[84px] shrink-0 flex-col items-center gap-2 md:w-[112px]">
                      <div className="aspect-square w-full animate-pulse rounded-md bg-muted" />
                      <div className="h-3 w-14 animate-pulse rounded-md bg-muted" />
                    </div>
                  ))
                : categories.map((cat) => {
                    const isActive = selectedCategory === cat.name;
                    return (
                      <button
                        key={cat.name}
                        type="button"
                        onClick={() => handleCategoryChange(cat.name, cat.id, isActive)}
                        aria-pressed={isActive}
                        className="group flex w-[84px] shrink-0 flex-col items-center gap-2 [-webkit-tap-highlight-color:transparent] md:w-[112px]"
                      >
                        <div
                          className={cn(
                            "relative aspect-square w-full overflow-hidden rounded-md bg-background shadow-card transition-[transform,box-shadow] duration-200",
                            !isActive &&
                              "[@media(hover:hover)]:group-hover:-translate-y-0.5 [@media(hover:hover)]:group-hover:shadow-card-hover",
                          )}
                        >
                          {cat.image ? (
                            <img src={cat.image} alt={cat.name} loading="lazy" className="h-full w-full object-cover" />
                          ) : (
                            <div className="h-full w-full bg-muted" />
                          )}
                          {isActive && (
                            <span className="pointer-events-none absolute inset-0 rounded-[inherit] ring-[3px] ring-inset ring-primary" />
                          )}
                        </div>
                        <span
                          className={cn(
                            "line-clamp-2 w-full break-words text-center text-[10px] font-extrabold uppercase leading-tight tracking-tight md:text-xs md:tracking-wide",
                            isActive ? "text-primary" : "text-fg-secondary",
                          )}
                        >
                          {cat.name}
                        </span>
                      </button>
                    );
                  })}
            </div>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      ref={sectionRef}
      id="categorias"
      className={cn(
        // sticky mantém o elemento no fluxo: ao chegar no topo ele apenas "gruda",
        // sem salto de layout nem animação (efeito sutil).
        isMenuExpress
          ? // top-7: gruda logo abaixo da barra de horário (h-7), que também fica fixa
          "sticky top-7 z-30 bg-background border-b border-border-subtle py-3"
          : "pb-10 md:pb-14",
        !isMenuExpress && (hasBanner ? "pt-6 sm:pt-8 md:pt-10" : "pt-4 sm:pt-6 md:pt-8")
      )}
    >

      <div className="mx-auto max-w-7xl px-4 md:px-8">
        {isImpact && (
          <ImpactSectionHeader
            title="Categorias"
            icon={LayoutGrid}
            actions={
              selectedCategory ? (
                <button
                  type="button"
                  onClick={clearCategoryFilter}
                  className="h-9 rounded-md bg-background px-3 text-xs font-black uppercase tracking-wide text-primary"
                >
                  Limpar filtro
                </button>
              ) : undefined
            }
          />
        )}

        {!isMenuExpress && !isImpact && (
          <div className="flex items-center justify-between gap-4">
            <h2 className="font-display text-2xl font-bold text-foreground md:text-3xl">
              Categorias
            </h2>
            {selectedCategory && (
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory(null);
                  setSelectedNicotineStrength(null);
                }}
                className="rounded-full border border-border px-4 py-2 text-sm font-medium text-foreground"
              >
                Limpar filtro
              </button>
            )}
          </div>
        )}

        {/* Topo do Header no Menu Express */}
        {isMenuExpress && (
          <div className="mb-3 space-y-2.5">
            {/* Input de Busca */}
            <div className="flex items-center gap-2">
            <div className="relative flex flex-1 items-center">
              <Search className="absolute left-3.5 h-4 w-4 text-muted-foreground" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Buscar no cardápio..."
                className="w-full pl-10 pr-9 py-2 rounded-full border border-border bg-muted/60 text-sm focus:outline-none focus:ring-2 focus:ring-primary/50 shadow-xs"
              />
              {searchTerm && (
                <button
                  onClick={() => setSearchTerm("")}
                  className="absolute right-3 p-1 rounded-full text-muted-foreground hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <SearchFilterButton className="shrink-0 border border-border bg-muted/60 p-2.5" />
            </div>
          </div>
        )}

        <div className={cn("relative", !isMenuExpress && "mt-6 impact:mt-5")}>
          {canScrollLeft && (
            <button
              type="button"
              onClick={() => scrollByAmount("left")}
              aria-label="Ver categorias anteriores"
              className="absolute left-[-16px] top-[42px] z-10 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-border bg-background shadow-md md:left-0 impact:rounded-md impact:border-0 impact:shadow-float"
            >
              <ChevronLeft className="h-5 w-5 text-primary" />
            </button>
          )}

          {canScrollRight && (
            <button
              type="button"
              onClick={() => scrollByAmount("right")}
              aria-label="Ver próximas categorias"
              className="absolute right-[-16px] top-[42px] z-10 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-border bg-background shadow-md md:right-0 impact:rounded-md impact:border-0 impact:shadow-float"
            >
              <ChevronRight className="h-5 w-5 text-primary" />
            </button>
          )}

          <div
            ref={scrollRef}
            className="scrollbar-none overflow-x-auto scroll-smooth"
          >
            <div className="flex min-w-max gap-2 px-1 pb-2 md:gap-6">
              {isLoading ? (
                isMenuExpress ? (
                  Array.from({ length: 6 }).map((_, i) => (
                    <div
                      key={i}
                      className="h-8 w-24 rounded-full bg-muted/80 animate-pulse shrink-0 border border-border"
                    />
                  ))
                ) : (
                  Array.from({ length: 6 }).map((_, i) => (
                    <div key={i} className="flex w-[88px] shrink-0 flex-col items-center gap-2 md:w-[104px]">
                      <div className="overflow-hidden rounded-full border-2 border-transparent bg-secondary p-1">
                        <div className="aspect-square w-20 rounded-full bg-zinc-800/50 animate-pulse md:w-24" />
                      </div>
                      <div className="h-4 w-16 bg-zinc-800/50 animate-pulse rounded-md mt-1" />
                    </div>
                  ))
                )
              ) : (
                categories.map((cat) => {
                  const groupKey = cat.id || cat.name;
                  const isActive = isScrollSpyMode ? activeGroupKey === groupKey : selectedCategory === cat.name;

                  if (isMenuExpress) {
                    return (
                      <button
                        key={cat.name}
                        ref={(el) => {
                          if (el) buttonRefs.current.set(groupKey, el);
                          else buttonRefs.current.delete(groupKey);
                        }}
                        type="button"
                        aria-current={isScrollSpyMode && isActive ? "true" : undefined}
                        onClick={() => handleCategoryChange(cat.name, cat.id, isActive)}
                        className={cn(
                          "px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap transition-all border shrink-0",
                          isActive
                            ? "bg-primary text-primary-foreground border-primary shadow-sm"
                            : "bg-muted/80 text-muted-foreground border-border hover:bg-muted"
                        )}
                      >
                        {cat.name}
                      </button>
                    );
                  }

                  return (
                    <button
                      key={cat.name}
                      type="button"
                      onClick={() => handleCategoryChange(cat.name, cat.id, isActive)}
                      className="flex w-[88px] shrink-0 flex-col items-center gap-2 md:w-[104px]"
                    >
                      <div
                        className={cn(
                          "overflow-hidden rounded-full border-2 bg-secondary p-1 impact:rounded-md impact:border-[3px] impact:bg-card impact:shadow-card",
                          isActive ? "border-primary" : "border-transparent"
                        )}
                      >
                        {cat.image ? (
                          <img
                            src={cat.image}
                            alt={cat.name}
                            className="aspect-square w-20 rounded-full object-cover md:w-24 impact:rounded-[3px]"
                          />
                        ) : (
                          <div className="aspect-square w-20 rounded-full bg-muted md:w-24 impact:rounded-[3px]" />
                        )}
                      </div>
                      <span
                        className={cn(
                          "text-center text-xs font-medium md:text-sm impact:text-[11px] impact:font-extrabold impact:uppercase impact:tracking-wide md:impact:text-xs",
                          isActive ? "text-primary" : "text-muted-foreground impact:text-foreground"
                        )}
                      >
                        {cat.name}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default CategoriesSection;
