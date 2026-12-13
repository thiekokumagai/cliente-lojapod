import { lazy, Suspense, useEffect, useState } from "react";
import { useActiveSeasonalTheme } from "@/seasonal/useActiveSeasonalTheme";
import { useAgeGate } from "@/contexts/AgeGateContext";
import { GIFT_OPENING_DURATION_MS, SEASONAL_THEMES } from "@/seasonal/seasonal-themes";
import { hasShownOpeningEffect, markOpeningEffectShown } from "@/seasonal/opening-effect-state";

// Desenho + CSS de cada efeito: só baixados quando aquele efeito vai mesmo aparecer
const GiftOpening = lazy(() => import("./GiftOpening"));
const Fireworks = lazy(() => import("./Fireworks"));

const EFFECT_COMPONENTS = { giftOpen: GiftOpening, fireworks: Fireworks } as const;
type ShowableEffect = keyof typeof EFFECT_COMPONENTS;
const isShowable = (effect: string): effect is ShowableEffect => effect in EFFECT_COMPONENTS;

const prefersReducedMotion = () =>
  typeof window !== "undefined" &&
  typeof window.matchMedia === "function" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Efeito ao abrir a loja (Tema sazonal). Aparece por cima, sem bloquear a loja, toda vez que a loja é
 * aberta ou recarregada (não ao trocar de tela dentro dela); qualquer toque fecha na hora e some sozinho
 * em ~2,4 s. Não aparece com o tema desligado, com o efeito "nenhum" ou com "reduzir movimento" ligado.
 * Loja 18+: só começa depois do "Sim" na pergunta de idade (nunca por trás dela nem depois do "Não").
 */
export function SeasonalOpeningEffect() {
  const theme = useActiveSeasonalTheme();
  const effect = theme?.decorations.openingEffect ?? "none";
  const { storeUnlocked } = useAgeGate();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!storeUnlocked || !theme || !isShowable(effect) || prefersReducedMotion()) return;
    if (hasShownOpeningEffect()) return;
    markOpeningEffectShown();
    setVisible(true);
  }, [storeUnlocked, theme, effect]);

  useEffect(() => {
    if (!visible) return;
    const close = () => setVisible(false);
    const timer = window.setTimeout(close, GIFT_OPENING_DURATION_MS);
    // O efeito não recebe clique (a loja continua usável); qualquer toque na página só o fecha.
    window.addEventListener("pointerdown", close, { capture: true });
    window.addEventListener("keydown", close, { capture: true });
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pointerdown", close, { capture: true });
      window.removeEventListener("keydown", close, { capture: true });
    };
  }, [visible]);

  if (!visible || !theme || !isShowable(effect)) return null;
  const Effect = EFFECT_COMPONENTS[effect];
  return (
    <Suspense fallback={null}>
      <Effect message={SEASONAL_THEMES[theme.themeId].openingMessage} />
    </Suspense>
  );
}

export default SeasonalOpeningEffect;
