import { lazy, Suspense } from "react";
import { useActiveSeasonalTheme } from "@/seasonal/useActiveSeasonalTheme";
import { SEASONAL_THEMES } from "@/seasonal/seasonal-themes";

// Cada enfeite (componente + CSS) só é baixado quando a loja liga esse enfeite
const SnowLayer = lazy(() => import("./SnowLayer"));
const LightsStrip = lazy(() => import("./LightsStrip"));

/** Pisca-pisca no topo da loja (Tema sazonal, só Natal), quando ligado no admin. */
export function SeasonalLights() {
  const theme = useActiveSeasonalTheme();
  // Pisca-pisca é enfeite de Natal: em outros temas não aparece
  if (!theme?.decorations.lights || !SEASONAL_THEMES[theme.themeId].supportsLights) return null;
  return (
    <Suspense fallback={<div className="h-[22px]" aria-hidden="true" />}>
      <LightsStrip colors={SEASONAL_THEMES[theme.themeId].lightColors} />
    </Suspense>
  );
}

const prefersReducedMotion = () =>
  typeof window !== "undefined" &&
  typeof window.matchMedia === "function" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Partículas caindo por cima da loja (neve no Natal, confete no Ano Novo), quando ligadas no admin.
 * Não bloqueia clique. Com "reduzir movimento" no aparelho, nem é baixada.
 */
export function SeasonalSnow() {
  const theme = useActiveSeasonalTheme();
  if (!theme?.decorations.snow || prefersReducedMotion()) return null;
  return (
    <Suspense fallback={null}>
      <SnowLayer kind={SEASONAL_THEMES[theme.themeId].particles} />
    </Suspense>
  );
}
