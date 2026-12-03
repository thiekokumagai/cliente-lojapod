import { useEffect, useMemo, useState } from "react";
import { orderBumpsService, type OrderBumpSuggestion } from "@/services/order-bumps";
import { buildBumpLines, type BumpLine } from "@/utils/order-bump-selection";
import type { BusinessType } from "@/hooks/useStoreSettings";

/**
 * Ofertas "Peça também" marcadas para a TELA DO PRODUTO (e para "os dois") que combinam com o produto
 * aberto, já em linhas escolhíveis (oferta com variação = uma linha por opção com estoque).
 * `enabled` falso (produto já no carrinho, esgotado...) não busca nada. Erro de rede: sem ofertas,
 * a tela do produto continua normal. Ofertas com montagem (loja de comida) ficam só no carrinho.
 */
export function useProductOrderBumps(
  productId: string | undefined,
  enabled = true,
  businessType?: BusinessType,
): BumpLine[] {
  const [offers, setOffers] = useState<OrderBumpSuggestion[]>([]);

  useEffect(() => {
    if (!productId || !enabled) {
      setOffers([]);
      return;
    }

    let alive = true;
    orderBumpsService
      .getSuggestions([productId], "PRODUCT")
      .then((data) => {
        if (alive) setOffers(data || []);
      })
      .catch(() => {
        if (alive) setOffers([]);
      });

    return () => {
      alive = false;
    };
  }, [productId, enabled]);

  return useMemo(() => buildBumpLines(offers, businessType), [offers, businessType]);
}
