import { useStoreSettings } from "@/hooks/useStoreSettings";
import { isSeasonalThemeId, type ActiveSeasonalTheme } from "./seasonal-themes";

/**
 * Tema sazonal valendo agora na loja. A API já manda só quando está ligado e dentro das datas;
 * aqui só se garante que o tema existe no catálogo deste front (tema novo na API e front antigo: nada).
 */
export function useActiveSeasonalTheme(): ActiveSeasonalTheme | null {
  const { data: settings } = useStoreSettings();
  const theme = settings?.activeSeasonalTheme;
  return theme && isSeasonalThemeId(theme.themeId) ? theme : null;
}
