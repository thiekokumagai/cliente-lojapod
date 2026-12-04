import type { SVGProps } from "react";
import type { SeasonalThemeId } from "./seasonal-themes";

/**
 * Desenhos dos temas sazonais. Este módulo só é baixado quando um tema está ativo
 * (import dinâmico no LogoWithHat), para não pesar a loja no resto do ano.
 */

/** Gorro de Papai Noel, com a ponta caída para a direita. Espelhado para o canto esquerdo. */
export function ChristmasHat(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 100 86" aria-hidden="true" focusable="false" {...props}>
      <path d="M14 66 C 18 38, 42 12, 76 10 C 88 10, 94 20, 88 30 C 72 30, 62 46, 68 66 Z" fill="#d42027" />
      <path d="M40 30 C 52 20, 64 14, 76 13 C 66 18, 56 26, 50 36 Z" fill="#ffffff" opacity="0.18" />
      <rect x="6" y="58" width="70" height="20" rx="10" fill="#ffffff" stroke="#e5e7eb" strokeWidth="2" />
      <circle cx="88" cy="30" r="9" fill="#ffffff" stroke="#e5e7eb" strokeWidth="2" />
    </svg>
  );
}

/** Uma taça de champanhe (copo, espumante dourado, haste e base). Desenhada em pé; o grupo inclina. */
function Flute({ transform }: { transform: string }) {
  return (
    <g transform={transform}>
      <path d="M-9 0 L 9 0 L 6 32 Q 0 39 -6 32 Z" fill="#ffffff" fillOpacity="0.55" stroke="#cbd5e1" strokeWidth="1.6" />
      <path d="M-8 9 L 8 9 L 6 32 Q 0 39 -6 32 Z" fill="#facc15" />
      <circle cx="-2" cy="18" r="1.3" fill="#fff7cc" />
      <circle cx="3" cy="25" r="1.1" fill="#fff7cc" />
      <rect x="-1.2" y="36" width="2.4" height="22" rx="1" fill="#e5e7eb" stroke="#cbd5e1" strokeWidth="0.8" />
      <ellipse cx="0" cy="59" rx="9" ry="2.8" fill="#e5e7eb" stroke="#cbd5e1" strokeWidth="1" />
    </g>
  );
}

/** Ano Novo: duas taças de champanhe brindando, com brilhos. Mesmo enquadramento do gorro (100×86). */
export function ChampagneToast(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 100 86" aria-hidden="true" focusable="false" {...props}>
      <Flute transform="translate(38 20) rotate(-16)" />
      <Flute transform="translate(62 20) rotate(16)" />
      {/* brilho do brinde, onde as taças se encontram */}
      <path d="M50 2 L 52.5 9 L 59 11 L 52.5 13 L 50 20 L 47.5 13 L 41 11 L 47.5 9 Z" fill="#facc15" stroke="#b45309" strokeWidth="1" />
      <circle cx="33" cy="6" r="2" fill="#facc15" />
      <circle cx="68" cy="5" r="1.6" fill="#facc15" />
    </svg>
  );
}

const SEASONAL_HATS: Record<SeasonalThemeId, (props: SVGProps<SVGSVGElement>) => JSX.Element> = {
  christmas: ChristmasHat,
  newYear: ChampagneToast,
};

/** Gorro do tema (export padrão para o React.lazy). */
export default function SeasonalHat({ themeId, ...props }: { themeId: SeasonalThemeId } & SVGProps<SVGSVGElement>) {
  const Hat = SEASONAL_HATS[themeId];
  return Hat ? <Hat {...props} /> : null;
}
