import { useActiveSeasonalTheme } from "@/seasonal/useActiveSeasonalTheme";
import { SEASONAL_THEMES } from "@/seasonal/seasonal-themes";

/**
 * Faixa do topo temporária do tema sazonal (ex.: "🎄 Pedidos até 23/12 chegam antes do Natal").
 * Só aparece com o tema ativo e texto preenchido; quando o tema acaba, some sozinha.
 */
export function SeasonalTopBanner() {
  const theme = useActiveSeasonalTheme();
  const text = theme?.decorations.bannerText?.trim();
  if (!theme || !text) return null;

  const { background, color } = SEASONAL_THEMES[theme.themeId].banner;
  return (
    <div
      role="note"
      data-testid="seasonal-top-banner"
      className="w-full px-4 py-2 text-center text-xs font-semibold sm:text-sm"
      style={{ background, color }}
    >
      {text}
    </div>
  );
}

export default SeasonalTopBanner;
