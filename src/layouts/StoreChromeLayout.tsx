import { useEffect } from "react";
import { Outlet } from "react-router-dom";

import AddedToCartModal from "@/components/AddedToCartModal";
import BackToTopButton from "@/components/BackToTopButton";
import CartSidebar from "@/components/CartSidebar";
import SeasonalTopBanner from "@/components/seasonal/SeasonalTopBanner";
import SeasonalOpeningEffect from "@/components/seasonal/SeasonalOpeningEffect";
import { SeasonalLights, SeasonalSnow } from "@/components/seasonal/SeasonalDecorations";
import StoreClosedModal from "@/components/StoreClosedModal";
import StoreTemporarilyClosedOverlay from "@/components/StoreTemporarilyClosedOverlay";
import MobileBottomNav from "@/components/MobileBottomNav";
import WhatsAppButton from "@/components/WhatsAppButton";
import MyOrdersButton from "@/components/MyOrdersButton";
import StoreNotFound from "@/components/StoreNotFound";
import StoreOffline from "@/components/StoreOffline";
import { useStoreSettings } from "@/hooks/useStoreSettings";
import { applyStoreFavicon } from "@/hooks/useStoreFavicon";
import { applyStoreTemplate } from "@/lib/store-template";
import { getApiBaseUrl } from "@/services/api";
import { buildImageUrl } from "@/utils/image-url";
import { io } from "socket.io-client";
import { useQueryClient } from "@tanstack/react-query";

/**
 * Chrome global da loja: carrinho, modal, navegação móvel e utilitários.
 * Mantém uma única montagem por sessão de rotas (ver SKILL.md — contexto de navegação).
 */
const StoreChromeLayout = () => {
  const { data: settings, isLoading, isError, error } = useStoreSettings();
  const queryClient = useQueryClient();

  const storeId = settings?.storeId;

  useEffect(() => {
    // O servidor só manda aviso de catálogo para quem pediu a loja (catalog.watch); sem storeId não conecta.
    if (!storeId) return;
    const socketUrl = getApiBaseUrl().replace(/\/api$/, '') || 'http://localhost:3000';
    const socket = io(socketUrl);

    socket.on('connect', () => {
      socket.emit('catalog.watch', { storeId });
    });

    socket.on('products.refresh', () => {
      console.log('Catalog update received via websocket');
      queryClient.invalidateQueries({ queryKey: ["api-products"] });
      queryClient.invalidateQueries({ queryKey: ["api-products-category"] });
    });

    socket.on('settings.refresh', () => {
      queryClient.invalidateQueries({ queryKey: ["store-settings"] });
    });

    socket.on('store.refresh', () => {
      queryClient.invalidateQueries({ queryKey: ["store-settings"] });
    });

    return () => {
      socket.disconnect();
    };
  }, [queryClient, storeId]);

  useEffect(() => {
    if (!settings) return;

    const updateMetaTag = (attrName: "property" | "name", attrValue: string, content: string) => {
      let meta = document.querySelector(`meta[${attrName}='${attrValue}']`) as HTMLMetaElement;
      if (!meta) {
        meta = document.createElement("meta");
        meta.setAttribute(attrName, attrValue);
        document.head.appendChild(meta);
      }
      meta.content = content;
    };

    if (settings.storeName) {
      document.title = settings.storeName;
      updateMetaTag("property", "og:title", `${settings.storeName} | Catálogo Online`);
      updateMetaTag("name", "twitter:title", `${settings.storeName} | Catálogo Online`);
      updateMetaTag("property", "og:site_name", settings.storeName);
      updateMetaTag("name", "author", settings.storeName);
      updateMetaTag("name", "description", `Acesse o catálogo online da ${settings.storeName}.`);
      updateMetaTag("property", "og:description", `Acesse o catálogo online da ${settings.storeName}.`);
    }

    if (settings.logoUrl) {
      const fullLogoUrl = buildImageUrl(settings.logoUrl);
      if (fullLogoUrl) {
        updateMetaTag("property", "og:image", fullLogoUrl);
        updateMetaTag("name", "twitter:image", fullLogoUrl);
      }
    }

    applyStoreFavicon(settings.faviconUrl);
    applyStoreTemplate(settings.templateId);

    // Aplicação dinâmica de cores primária e secundária do tema
    if (settings.primaryColor) {
      document.documentElement.style.setProperty("--primary-custom", settings.primaryColor);
      
      // Converter HEX para HSL para CSS Tailwind nativo
      const hexToHsl = (hex: string) => {
        let result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
        if (!result) return null;
        let r = parseInt(result[1], 16) / 255;
        let g = parseInt(result[2], 16) / 255;
        let b = parseInt(result[3], 16) / 255;
        let max = Math.max(r, g, b), min = Math.min(r, g, b);
        let h = 0, s = 0, l = (max + min) / 2;
        if (max !== min) {
          let d = max - min;
          s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
          switch (max) {
            case r: h = (g - b) / d + (g < b ? 6 : 0); break;
            case g: h = (b - r) / d + 2; break;
            case b: h = (r - g) / d + 4; break;
          }
          h /= 6;
        }
        return `${Math.round(h * 360)} ${Math.round(s * 100)}% ${Math.round(l * 100)}%`;
      };

      const primaryHsl = hexToHsl(settings.primaryColor);
      if (primaryHsl) {
        document.documentElement.style.setProperty("--primary", primaryHsl);
        document.documentElement.style.setProperty("--ring", primaryHsl);
      }
    }

    // Aplicação da cor de preços independente
    if (settings.priceColor) {
      document.documentElement.style.setProperty("--price-color", settings.priceColor);
    } else if (settings.primaryColor) {
      document.documentElement.style.setProperty("--price-color", settings.primaryColor);
    }
  }, [settings]);

  if (isError) {
    if (error instanceof Error && error.message === "STORE_OFFLINE") {
      return <StoreOffline />;
    }
    return <StoreNotFound />;
  }

  if (isLoading && !settings) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    );
  }

  if (!settings && !isLoading) {
    return <StoreNotFound />;
  }

  return (
    <>
      {/* Tema sazonal: faixa do topo temporária (só com o tema ativo e texto preenchido) */}
      {/* Tema sazonal: pisca-pisca no topo e neve por cima (só os enfeites ligados no admin) */}
      <SeasonalLights />
      <SeasonalTopBanner />
      {/* Tema sazonal: efeito ao abrir a loja (por cima, sem bloquear) */}
      <SeasonalOpeningEffect />
      <SeasonalSnow />
      <Outlet />
      <CartSidebar />
      <AddedToCartModal />
      <StoreClosedModal />
      <StoreTemporarilyClosedOverlay />
      <MobileBottomNav />
      <WhatsAppButton />
      <MyOrdersButton />
      <BackToTopButton />
    </>
  );
};

export default StoreChromeLayout;
