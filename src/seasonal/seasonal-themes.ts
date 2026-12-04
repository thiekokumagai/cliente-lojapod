/**
 * Catálogo de "Temas sazonais" (decoração da loja em datas como o Natal). Não confundir com o
 * `templateId`, que é o layout da loja. Os desenhos ficam em arquivos carregados só quando o tema
 * está ativo.
 *
 * Temas: Natal e Ano Novo. Precisa ter os mesmos ids da API e do admin.
 */

export type SeasonalThemeId = "christmas" | "newYear";
export type HatCorner = "left" | "right";
export type HatSize = "sm" | "md" | "lg";

/** Efeito por cima da loja ao abrir o site. */
export type OpeningEffect = "none" | "giftOpen" | "fireworks";

export interface SeasonalDecorations {
  logoHat: boolean;
  hatCorner: HatCorner;
  hatSize: HatSize;
  bannerText: string | null;
  /** Ausente em API antiga: tratado como "none". */
  openingEffect?: OpeningEffect;
  /** Partículas caindo por cima da loja (neve no Natal, confete no Ano Novo). */
  snow?: boolean;
  /** Pisca-pisca no topo da loja. */
  lights?: boolean;
}

/** Duração total dos efeitos de abertura (igual às animações do CSS), em ms. */
export const GIFT_OPENING_DURATION_MS = 2400;

/** O que a API manda na vitrine: só quando o tema está ligado e dentro das datas. */
export interface ActiveSeasonalTheme {
  themeId: SeasonalThemeId;
  endsAt: string | null;
  decorations: SeasonalDecorations;
}

/** Tipo de partícula que cai: flocos brancos (neve) ou confete dourado/prateado. */
export type ParticleKind = "snow" | "confetti";

export interface SeasonalThemeCatalogEntry {
  id: SeasonalThemeId;
  name: string;
  /** Textos prontos para a faixa do topo (o admin sugere). */
  suggestedBannerTexts: string[];
  /** Cores da faixa do topo deste tema. */
  banner: { background: string; color: string };
  /** Mensagem do efeito de abertura. */
  openingMessage: string;
  /** Partícula que cai quando o enfeite está ligado. */
  particles: ParticleKind;
  /** Pisca-pisca existe neste tema? (só no Natal) */
  supportsLights: boolean;
  /** Cores das luzinhas do pisca-pisca. */
  lightColors: string[];
}

export const SEASONAL_THEMES: Record<SeasonalThemeId, SeasonalThemeCatalogEntry> = {
  christmas: {
    id: "christmas",
    name: "Natal",
    suggestedBannerTexts: [
      "🎄 Feliz Natal! Peça já o seu presente",
      "🎅 Pedidos até 23/12 chegam antes do Natal",
      "🎁 Boas festas! Aproveite nossas ofertas de Natal",
    ],
    banner: { background: "#b91c1c", color: "#ffffff" },
    openingMessage: "Feliz Natal! 🎄",
    particles: "snow",
    supportsLights: true,
    lightColors: ["#ef4444", "#22c55e", "#facc15", "#3b82f6"],
  },
  newYear: {
    id: "newYear",
    name: "Ano Novo",
    suggestedBannerTexts: [
      "🥂 Feliz Ano Novo! Comece o ano com a gente",
      "🎆 Pedidos até 30/12 chegam antes da virada",
      "✨ Ofertas de Réveillon: aproveite!",
    ],
    banner: { background: "#0f172a", color: "#facc15" },
    openingMessage: "Feliz Ano Novo! 🥂",
    particles: "confetti",
    supportsLights: false,
    lightColors: ["#facc15", "#e5e7eb", "#fbbf24", "#cbd5e1"],
  },
};

export const isSeasonalThemeId = (id: unknown): id is SeasonalThemeId =>
  typeof id === "string" && id in SEASONAL_THEMES;

/** Altura do gorro/chapéu em relação à altura da logo. */
export const HAT_SIZE_RATIO: Record<HatSize, number> = { sm: 0.38, md: 0.52, lg: 0.68 };
