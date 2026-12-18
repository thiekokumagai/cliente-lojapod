import { useId, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, DollarSign, Gift, Percent } from "lucide-react";
import { storeLoyaltyService } from "@/services/loyalty";
import { getLoyaltyHeadline, getLoyaltyProgramRules, getLoyaltySummary } from "@/utils/loyalty";

interface LoyaltyProgramBannerProps {
  className?: string;
}

/**
 * Informativo do programa de fidelidade ATIVO DA LOJA, acima da listagem de produtos.
 * Não consulta nem mostra dados do cliente (a consulta vai sem telefone e a API devolve
 * só o programa). Selos, pontos e saldo do cliente ficam no LoyaltyCardWidget do carrinho.
 *
 * Card claro (borda fina, ícone em círculo verde), no mesmo estilo do card de Indique e Ganhe:
 * título e resumo de uma linha cada; as regras completas abrem dentro do card em "Regras".
 */
export default function LoyaltyProgramBanner({ className = "" }: LoyaltyProgramBannerProps) {
  const [open, setOpen] = useState(false);
  const rulesId = useId();
  const { data } = useQuery({
    queryKey: ["store-loyalty-card", ""],
    queryFn: () => storeLoyaltyService.getCard(),
    staleTime: 1000 * 60 * 2,
    retry: false,
  });

  const program = data?.program;
  if (!program || !program.isActive) return null;

  const Icon =
    program.type === "CASHBACK" || program.type === "PROGRESSIVE_DISCOUNT"
      ? Percent
      : program.type === "POINTS_DISCOUNT"
      ? DollarSign
      : Gift;
  const rules = getLoyaltyProgramRules(program);

  return (
    <div className={className}>
      <section
        aria-label="Programa de fidelidade da loja"
        className="flex min-h-[4.25rem] flex-col justify-center rounded-2xl border border-border bg-card px-3 py-3 text-card-foreground shadow-sm sm:px-4 impact:rounded-md impact:border-l-4 impact:border-l-green-600 impact:shadow-card"
      >
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-green-600 text-white">
            <Icon className="h-5 w-5" strokeWidth={2.25} />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="line-clamp-2 text-sm font-bold leading-tight text-foreground sm:text-base">
              {getLoyaltyHeadline(program)}
            </h2>
            <p className="mt-0.5 flex min-w-0 items-center gap-1.5 text-xs leading-tight text-muted-foreground">
              <span className="truncate">{getLoyaltySummary(program)}</span>
              {rules.length > 0 && (
                <button
                  type="button"
                  onClick={() => setOpen((v) => !v)}
                  aria-expanded={open}
                  aria-controls={rulesId}
                  className="inline-flex shrink-0 items-center gap-0.5 font-semibold text-foreground underline-offset-2 hover:underline"
                >
                  {open ? "Fechar" : "Regras"}
                  <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`} />
                </button>
              )}
            </p>
          </div>
        </div>

        {/* As regras abrem dentro do card; a grade usa items-start, então o card vizinho não estica. */}
        {open && rules.length > 0 && (
          <ul id={rulesId} className="mt-2.5 space-y-1 border-t border-border pt-2 text-xs text-muted-foreground">
            {rules.map((rule) => (
              <li key={rule} className="first-letter:uppercase">
                {rule}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
