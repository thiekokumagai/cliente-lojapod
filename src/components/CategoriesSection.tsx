import { useRef, useState, useEffect, type MutableRefObject } from "react";
import SearchFilterButton from "@/components/SearchFilterButton";
import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import { useCart } from "@/contexts/CartContext";
import { useCategories } from "@/hooks/useProducts";
import { useStoreSettings } from "@/hooks/useStoreSettings";
import {
  CATEGORY_GROUP_ATTR,
  findCategoryGroupElement,
  getMenuExpressStickyOffset,
  getSiteHeaderHeight,
  pickActiveCategory,
  useCategoryScrollSpyEnabled,
} from "@/hooks/useCategoryScrollSpy";
import { cn } from "@/lib/utils";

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

  // --- Scroll-spy (Menu Express ou Clássico + admin ordenando por categoria) ---
  const isMenuExpress = settings?.templateId === "menu-express";
  const isScrollSpyMode = useCategoryScrollSpyEnabled();
  // No Clássico a fila de círculos não é fixa: ao sair da tela, uma barra compacta fixa assume
  const hasClassicStickyBar = isScrollSpyMode && !isMenuExpress;
  const [activeGroupKey, setActiveGroupKey] = useState<string | null>(null);
  const [stickyBar, setStickyBar] = useState({ visible: false, top: 0 });
  const buttonRefs = useRef(new Map<string, HTMLButtonElement>());
  const stickyBarRef = useRef<HTMLDivElement>(null);
  const stickyScrollRef = useRef<HTMLDivElement>(null);
  const stickyButtonRefs = useRef(new Map<string, HTMLButtonElement>());

  /** Altura do que fica fixo no topo, para a categoria parar logo abaixo. */
  const getStickyOffset = () =>
    isMenuExpress
      ? getMenuExpressStickyOffset(sectionRef.current)
      : // A barra compacta conta mesmo escondida (visibility:hidden mantém a altura):
        // depois do toque a página rola e ela aparece por cima do título.
        getSiteHeaderHeight() + (stickyBarRef.current?.offsetHeight ?? 0);
  // Enquanto a página rola por causa de um toque, a categoria tocada fica fixa (evita "piscar")
  const scrollLockRef = useRef<{ key: string; timer: number } | null>(null);

  useEffect(() => {
    if (!isScrollSpyMode) {
      setActiveGroupKey(null);
      setStickyBar({ visible: false, top: 0 });
      return;
    }

    let frame = 0;
    const updateStickyBar = () => {
      if (isMenuExpress) return;
      const headerHeight = getSiteHeaderHeight();
      const sectionBottom = sectionRef.current?.getBoundingClientRect().bottom ?? Infinity;
      const visible = sectionBottom <= headerHeight;
      setStickyBar((prev) =>
        prev.visible === visible && prev.top === headerHeight ? prev : { visible, top: headerHeight },
      );
    };
    const update = () => {
      frame = 0;
      updateStickyBar();
      if (scrollLockRef.current) return;
      const offset = getStickyOffset();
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
    // getStickyOffset só depende de isMenuExpress e de refs
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isScrollSpyMode, isMenuExpress]);

  // Centraliza o botão ativo nas barras horizontais (sem mexer na rolagem vertical da página)
  useEffect(() => {
    if (!activeGroupKey) return;
    const pairs: Array<[HTMLDivElement | null, HTMLButtonElement | undefined]> = [
      [scrollRef.current, buttonRefs.current.get(activeGroupKey)],
      [stickyScrollRef.current, stickyButtonRefs.current.get(activeGroupKey)],
    ];
    for (const [container, button] of pairs) {
      if (!container || !button) continue;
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
    }
  }, [activeGroupKey, stickyBar.visible]);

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
    const top = target.getBoundingClientRect().top + window.scrollY - getStickyOffset();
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
    const amount = Math.min(320, container.clientWidth * 0.75);
    container.scrollBy({
      left: direction === "left" ? -amount : amount,
      behavior: "smooth",
    });
  };

  /** Pílula de categoria (barra do Menu Express e barra compacta do Clássico). */
  const renderCategoryPill = (
    cat: (typeof categories)[number],
    refs: MutableRefObject<Map<string, HTMLButtonElement>>,
  ) => {
    const groupKey = cat.id || cat.name;
    const isActive = isScrollSpyMode ? activeGroupKey === groupKey : selectedCategory === cat.name;
    return (
      <button
        key={cat.name}
        ref={(el) => {
          if (el) refs.current.set(groupKey, el);
          else refs.current.delete(groupKey);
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
  };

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
        {!isMenuExpress && (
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

        <div className={cn("relative", !isMenuExpress && "mt-6")}>
          {canScrollLeft && (
            <button
              type="button"
              onClick={() => scrollByAmount("left")}
              aria-label="Ver categorias anteriores"
              className="absolute left-[-16px] top-[42px] z-10 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-border bg-background shadow-md md:left-0"
            >
              <ChevronLeft className="h-5 w-5 text-primary" />
            </button>
          )}

          {canScrollRight && (
            <button
              type="button"
              onClick={() => scrollByAmount("right")}
              aria-label="Ver próximas categorias"
              className="absolute right-[-16px] top-[42px] z-10 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-border bg-background shadow-md md:right-0"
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

                  if (isMenuExpress) return renderCategoryPill(cat, buttonRefs);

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
                      className="flex w-[88px] shrink-0 flex-col items-center gap-2 md:w-[104px]"
                    >
                      <div
                        className={cn(
                          "overflow-hidden rounded-full border-2 bg-secondary p-1",
                          isActive ? "border-primary" : "border-transparent"
                        )}
                      >
                        {cat.image ? (
                          <img
                            src={cat.image}
                            alt={cat.name}
                            className="aspect-square w-20 rounded-full object-cover md:w-24"
                          />
                        ) : (
                          <div className="aspect-square w-20 rounded-full bg-muted md:w-24" />
                        )}
                      </div>
                      <span
                        className={cn(
                          "text-center text-xs font-medium md:text-sm",
                          isActive ? "text-primary" : "text-muted-foreground"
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

      {/* Clássico: barra compacta fixa logo abaixo do cabeçalho, só depois que os círculos saem da tela.
          Fica sempre montada (invisible) para a altura entrar no cálculo da rolagem. */}
      {hasClassicStickyBar && categories.length > 0 && (
        <div
          ref={stickyBarRef}
          data-testid="classic-category-sticky-bar"
          aria-hidden={!stickyBar.visible}
          style={{ top: stickyBar.top }}
          className={cn(
            "fixed inset-x-0 z-30 border-b border-border-subtle bg-background/95 py-2 shadow-sm backdrop-blur-md transition-all duration-200",
            stickyBar.visible ? "visible translate-y-0 opacity-100" : "invisible -translate-y-2 opacity-0"
          )}
        >
          <div ref={stickyScrollRef} className="scrollbar-none mx-auto max-w-7xl overflow-x-auto px-4 md:px-8">
            <div className="flex min-w-max gap-2 px-1">
              {categories.map((cat) => renderCategoryPill(cat, stickyButtonRefs))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};

export default CategoriesSection;
