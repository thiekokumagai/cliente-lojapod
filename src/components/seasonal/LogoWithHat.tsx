import { lazy, Suspense, type ReactNode } from "react";
import { useActiveSeasonalTheme } from "@/seasonal/useActiveSeasonalTheme";
import { HAT_SIZE_RATIO } from "@/seasonal/seasonal-themes";

// O desenho só é baixado quando a loja está com tema sazonal ativo
const SeasonalHat = lazy(() => import("@/seasonal/seasonal-art"));

interface LogoWithHatProps {
  children: ReactNode;
  className?: string;
}

/**
 * Envolve a logo da loja. Com tema sazonal ativo e o gorro ligado, desenha o gorro no canto de cima
 * escolhido no admin, no tamanho escolhido (proporcional à altura da logo). Sem tema: só a logo.
 */
export function LogoWithHat({ children, className = "" }: LogoWithHatProps) {
  const theme = useActiveSeasonalTheme();
  const decorations = theme?.decorations;

  if (!theme || !decorations?.logoHat) return <>{children}</>;

  const ratio = HAT_SIZE_RATIO[decorations.hatSize] ?? HAT_SIZE_RATIO.md;
  const isLeft = decorations.hatCorner === "left";

  return (
    <span className={`relative inline-flex ${className}`} data-testid="logo-with-hat">
      {children}
      <Suspense fallback={null}>
        <SeasonalHat
          themeId={theme.themeId}
          data-testid="seasonal-hat"
          data-corner={decorations.hatCorner}
          data-size={decorations.hatSize}
          className="pointer-events-none absolute z-10 drop-shadow-sm"
          style={{
            height: `${ratio * 100}%`,
            width: "auto",
            top: `-${ratio * 42}%`,
            ...(isLeft ? { left: `-${ratio * 18}%` } : { right: `-${ratio * 18}%` }),
            // A ponta do gorro cai para fora da logo: no canto esquerdo o desenho é espelhado
            transform: isLeft ? "scaleX(-1) rotate(12deg)" : "rotate(12deg)",
          }}
        />
      </Suspense>
    </span>
  );
}

export default LogoWithHat;
