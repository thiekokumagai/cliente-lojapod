import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface ImpactSectionHeaderProps {
  title: ReactNode;
  icon?: LucideIcon;
  subtitle?: ReactNode;
  /** Botões à direita da faixa (setas, ordenar, limpar filtro) */
  actions?: ReactNode;
  className?: string;
}

/**
 * Título de seção do template Impacto: faixa na cor da loja, de ponta a ponta no celular,
 * com o canto direito cortado na diagonal no computador.
 */
const ImpactSectionHeader = ({ title, icon: Icon, subtitle, actions, className }: ImpactSectionHeaderProps) => (
  <div
    className={cn(
      "relative -mx-4 flex items-center justify-between gap-4 overflow-hidden bg-primary px-4 py-3 text-primary-foreground md:mx-0 md:py-4 md:pl-6 md:pr-14 md:[clip-path:polygon(0_0,100%_0,calc(100%-28px)_100%,0_100%)]",
      className,
    )}
  >
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 opacity-[0.08] [background-image:repeating-linear-gradient(-45deg,#fff_0_2px,transparent_2px_14px)]"
    />
    <div className="relative flex min-w-0 items-center gap-3">
      {Icon && <Icon className="h-7 w-7 shrink-0 md:h-9 md:w-9" aria-hidden="true" />}
      <div className="min-w-0">
        {/* leading 1.15: com truncate (overflow hidden), leading-none corta o til de "PROMOÇÕES" */}
        <h2 className="truncate font-impact text-[28px] uppercase leading-[1.15] tracking-wide md:text-5xl">{title}</h2>
        {subtitle && (
          <p className="mt-0.5 truncate text-[11px] font-bold uppercase tracking-[0.14em] text-primary-foreground/80 md:text-xs">
            {subtitle}
          </p>
        )}
      </div>
    </div>
    {actions && <div className="relative flex shrink-0 items-center gap-2">{actions}</div>}
  </div>
);

export default ImpactSectionHeader;
