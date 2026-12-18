import { useEffect, useRef, useState } from "react";
import { useSearchParams, useParams, useNavigate } from "react-router-dom";
import SiteHeader from "@/components/SiteHeader";
import MenuExpressHeader from "@/components/MenuExpressHeader";
import UrbanHeader from "@/components/UrbanHeader";
import UrbanSidebar from "@/components/UrbanSidebar";
import UrbanCategoryDrawer from "@/components/UrbanCategoryDrawer";
import UrbanFeaturedHeader from "@/components/UrbanFeaturedHeader";
import FloatingCartBar from "@/components/FloatingCartBar";
import HeroBanner from "@/components/HeroBanner";
import CategoriesSection from "@/components/CategoriesSection";
import NicotineFilter from "@/components/NicotineFilter";
import PromotionsSection from "@/components/PromotionsSection";
import FeaturedSection from "@/components/FeaturedSection";
import AllProductsSection from "@/components/AllProductsSection";
import SiteFooter from "@/components/SiteFooter";
import LoyaltyProgramBanner from "@/components/LoyaltyProgramBanner";
import ReferralInviteBanner from "@/components/ReferralInviteBanner";
import { useCart } from "@/contexts/CartContext";
import ProductDetailsModal from "@/components/ProductDetailsModal";
import { useStoreMobilePadding } from "@/hooks/use-store-mobile-padding";
import { useProducts, useCategories, useProduct } from "@/hooks/useProducts";
import { useStoreSettings } from "@/hooks/useStoreSettings";
import { isImpactTemplate } from "@/lib/store-template";
import { matchesProductSearch } from "@/utils/search";
import { getProductPath } from "@/utils/productUrl";

const Index = () => {
  const {
    searchTerm,
    setSearchTerm,
    selectedCategory,
    selectedCategoryId,
    setSelectedCategory,
    selectedNicotineStrength,
    selectedVariationFilters,
    setSelectedNicotineStrength,
  } = useCart();
  const mobileBottom = useStoreMobilePadding("home");
  const { data: settings, isLoading: isSettingsLoading } = useStoreSettings();
  const { data: allProducts = [], isLoading } = useProducts(selectedCategoryId);
  const { data: apiCategories = [] } = useCategories();
  const [searchParams, setSearchParams] = useSearchParams();
  const modalProductId = searchParams.get("modal");
  const modalProduct = allProducts.find((p) => p.id === modalProductId);
  const { slug } = useParams();
  const navigate = useNavigate();

  // Celular: o produto abre na janela via ?modal=<id>; o endereço mostra o link amigável
  // (/produto/<nome>/<id>), que é o que o cliente copia e compartilha. Fechar volta para "/".
  useEffect(() => {
    if (!modalProduct || !window.location.search.includes("modal=")) return;
    window.history.replaceState(window.history.state, "", getProductPath(modalProduct));
  }, [modalProduct]);

  const lastAppliedSlug = useRef<string | null>(null);

  useEffect(() => {
    // 1. Check old URL query param format
    const urlCategoryId = searchParams.get("categoryId");
    const urlCategoryName = searchParams.get("category");
    if (urlCategoryId && urlCategoryName) {
      if (selectedCategoryId !== urlCategoryId) {
        setSelectedCategory(urlCategoryName, urlCategoryId);
      }
      searchParams.delete("categoryId");
      searchParams.delete("category");
      setSearchParams(searchParams, { replace: true });
      return;
    }

    // 2. Check nice slug format from route
    if (slug && apiCategories.length > 0) {
      const generateSlug = (name: string) => 
        name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, '-');
      
      const matchedCategory = apiCategories.find(c => generateSlug(c.nome) === slug);
      
      // If we already applied this slug, but the user manually changed the category in the UI to something else,
      // we should clean the URL so it doesn't mismatch the selected category.
      if (lastAppliedSlug.current === slug && selectedCategoryId && matchedCategory && selectedCategoryId !== matchedCategory.id) {
        navigate('/', { replace: true });
        return;
      }

      // Apply the slug category on first load
      if (matchedCategory && lastAppliedSlug.current !== slug) {
        setSelectedCategory(matchedCategory.nome, matchedCategory.id);
        lastAppliedSlug.current = slug;
      }
    }
  }, [searchParams, selectedCategoryId, setSelectedCategory, setSearchParams, slug, apiCategories]);

  const normalizedSearch = searchTerm.trim().toLowerCase();
  const showBanner = !selectedCategory && !normalizedSearch && !selectedNicotineStrength && selectedVariationFilters.length === 0;

  const allowsNotification = settings?.enableStockAlertNotification !== false;

  const hasResults = allProducts.some((product) => {
    const groups =
      product.variationGroups && product.variationGroups.length > 0
        ? product.variationGroups
        : product.variationGroup
          ? [product.variationGroup]
          : [];

    const hasAvailableVariations =
      groups.length > 0
        ? groups.some((group) => group.options.some((option) => option.available))
        : (product.stock ?? 0) > 0;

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

  const handleClearSearch = () => {
    setSearchTerm("");
    setSelectedCategory(null);
    setSelectedNicotineStrength(null);
  };

  useEffect(() => {
    let isRestoring = false;
    let timerId: ReturnType<typeof setTimeout> | null = null;
    let timeouts: ReturnType<typeof setTimeout>[] = [];

    if (!isLoading) {
      const savedScroll = sessionStorage.getItem("store_scroll_pos");
      if (savedScroll) {
        const targetScroll = parseInt(savedScroll, 10);
        if (targetScroll > 0) {
          isRestoring = true;
          const doScroll = () => {
            window.scrollTo(0, targetScroll);
          };

          // Immediate restore
          doScroll();
          requestAnimationFrame(doScroll);
          
          const delays = [10, 30, 80, 150, 300, 500];
          delays.forEach(delay => {
            timeouts.push(setTimeout(doScroll, delay));
          });

          timerId = setTimeout(() => {
            isRestoring = false;
          }, 600);
        }
      }
    }

    const handleScroll = () => {
      if (!isRestoring) {
        sessionStorage.setItem("store_scroll_pos", window.scrollY.toString());
      }
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", handleScroll);
      if (timerId) clearTimeout(timerId);
      timeouts.forEach(t => clearTimeout(t));
    };
  }, [isLoading]);

  if (isSettingsLoading && !settings) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    );
  }

  const isMenuExpress = settings?.templateId === "menu-express";
  const isUrban = settings?.templateId === "urban" || settings?.templateId === "podify";
  const [isCategoryDrawerOpen, setIsCategoryDrawerOpen] = useState(false);

  if (isUrban) {
    return (
      <div className={`min-h-screen bg-slate-50 md:pb-0 ${mobileBottom}`}>
        <UrbanHeader onOpenCategoriesMenu={() => setIsCategoryDrawerOpen(true)} />
        
        {/* Main Content Area */}
        <div className="mx-auto max-w-7xl px-2 sm:px-6 lg:px-8 py-3 sm:py-6">
          <div className="flex gap-6 lg:gap-8 items-start">
            
            {/* Desktop Left Sidebar */}
            <UrbanSidebar />

            {/* Main Products Container */}
            <main className="flex-1 min-w-0 space-y-4 sm:space-y-6">
              {showBanner && <HeroBanner />}
              
              <UrbanFeaturedHeader />

              <NicotineFilter />

              {!isLoading && !hasResults && (normalizedSearch || selectedNicotineStrength) && (
                <section className="py-12 bg-white rounded-2xl border border-slate-200 p-6 text-center">
                  <h2 className="text-2xl font-bold text-foreground">Nenhum produto encontrado</h2>
                  <p className="mt-2 text-muted-foreground">
                    Sua busca não retornou nenhum produto, altere seus filtros ou seu termo de busca.
                  </p>
                  <button
                    type="button"
                    onClick={handleClearSearch}
                    className="mt-6 rounded-xl bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
                  >
                    Limpar busca
                  </button>
                </section>
              )}

              {/* Fidelidade e Indique e Ganhe: 2 colunas no computador, 1 no celular; items-start impede que as regras abertas estiquem o card vizinho; sozinho, o card ocupa a largura toda; e empty:hidden some com o bloco quando nenhum aparece. */}
              <div className="flex flex-col gap-3 md:flex-row md:items-start md:[&>*]:min-w-0 md:[&>*]:flex-1 empty:hidden">
                <LoyaltyProgramBanner />
                <ReferralInviteBanner />
              </div>

              <FeaturedSection />
              <PromotionsSection />
              <AllProductsSection />
            </main>
          </div>
        </div>

        <SiteFooter />

        {/* Mobile Categories Drawer */}
        <UrbanCategoryDrawer
          isOpen={isCategoryDrawerOpen}
          onClose={() => setIsCategoryDrawerOpen(false)}
        />

        {modalProductId && modalProduct && (
          <ProductDetailsModal
            product={modalProduct}
            onClose={() => {
              searchParams.delete("modal");
              setSearchParams(searchParams, { replace: true });
              window.history.pushState({}, '', '/');
            }}
          />
        )}
      </div>
    );
  }

  return (
    <div className={`min-h-screen bg-background md:pb-0 impact:bg-canvas ${mobileBottom}`}>
      {isMenuExpress ? (
        <MenuExpressHeader />
      ) : (
        <>
          <SiteHeader />
          {showBanner && <HeroBanner />}
        </>
      )}
      <CategoriesSection />
      <NicotineFilter />
      {!isLoading && !hasResults && (normalizedSearch || selectedNicotineStrength) && (
        <section className="py-12">
          <div className="mx-auto max-w-7xl px-4 text-center md:px-8">
            <h2 className="text-2xl font-bold text-foreground">Nenhum produto encontrado</h2>
            <p className="mt-2 text-muted-foreground">
              Sua busca não retornou nenhum produto altere seus filtros ou seu termo de busca
            </p>
            <button
              type="button"
              onClick={handleClearSearch}
              className="mt-6 rounded-xl bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
            >
              Limpar busca
            </button>
          </div>
        </section>
      )}
      {/* Margens negativas encostam a faixa nas seções vizinhas (Categorias pb-10 e Destaques py-8 my-4),
          que sobravam muito espaço em volta dela no tema Clássico. */}
      {/* Fidelidade e Indique e Ganhe: 2 colunas no computador, 1 no celular; items-start impede que as regras abertas estiquem o card vizinho; sozinho, o card ocupa a largura toda; e empty:hidden some com o bloco quando nenhum aparece. */}
      <div
        className={`relative mx-auto max-w-7xl px-4 md:px-8 flex flex-col gap-3 md:flex-row md:items-start md:[&>*]:min-w-0 md:[&>*]:flex-1 empty:hidden ${
          isImpactTemplate(settings?.templateId)
            ? "mt-6 -mb-1"
            : `-mb-2 md:-mb-4 ${isMenuExpress ? "mt-6" : "-mt-6 md:-mt-8"}`
        }`}
      >
        <LoyaltyProgramBanner />
        <ReferralInviteBanner />
      </div>
      <FeaturedSection />
      <PromotionsSection />
      <AllProductsSection />
      <SiteFooter />
      {isMenuExpress && <FloatingCartBar />}
      
      {modalProductId && modalProduct && (
        <ProductDetailsModal
          product={modalProduct}
          onClose={() => {
            searchParams.delete("modal");
            setSearchParams(searchParams, { replace: true });
            window.history.pushState({}, '', '/');
          }}
        />
      )}
    </div>
  );
};

export default Index;
