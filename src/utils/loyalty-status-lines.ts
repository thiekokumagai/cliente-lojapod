/** Resumo de fidelidade que a API manda junto com o pedido (`loyaltyStatus`). */
export interface OrderLoyaltyStatus {
  programType?: string | null;
  status?: string | null;
  currentStamps?: number | null;
  stampsRequired?: number | null;
  pointsBalance?: number | null;
  cashbackBalance?: number | null;
  currentTierPercent?: number | null;
  pendingStamps?: number | null;
  pendingPoints?: number | null;
  pendingCashback?: number | null;
}

const brl = (value: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number.isFinite(value) ? value : 0);

const num = (value: unknown, min = 0) => Math.max(min, Number(value || 0) || 0);

function balanceLine(s: OrderLoyaltyStatus): string | null {
  if (s.status === "NEW") return "Cliente novo no programa";
  const stamps = num(s.currentStamps);
  const required = num(s.stampsRequired || 10, 1);
  const points = Math.round(num(s.pointsBalance));
  switch (s.programType) {
    case "FREE_PRODUCT": {
      const remaining = Math.max(0, required - stamps);
      return `Selos ${stamps}/${required} ${remaining === 0 ? "(cartão completo!)" : `(faltam ${remaining})`}`;
    }
    case "POINTS_DISCOUNT":
      return `${points} pts`;
    case "CASHBACK":
      return `Cashback ${brl(num(s.cashbackBalance))}`;
    case "PROGRESSIVE_DISCOUNT": {
      const tier = num(s.currentTierPercent);
      return `${stamps} pedidos${tier > 0 ? ` (${tier}% de desconto)` : ""}`;
    }
    case "HYBRID":
      return `Selos ${stamps}/${required} | ${points} pts`;
    default:
      return null;
  }
}

function pendingLine(s: OrderLoyaltyStatus, paid: boolean): string | null {
  const stamps = num(s.pendingStamps);
  const points = Math.round(num(s.pendingPoints));
  const cashback = num(s.pendingCashback);
  const prefix = paid ? "Este pedido" : "Ao pagar";
  const current = num(s.currentStamps);
  const required = num(s.stampsRequired || 10, 1);
  switch (s.programType) {
    case "FREE_PRODUCT":
      if (!stamps) return null;
      return `${prefix}: +${stamps} selo ${current + stamps >= required ? "(cartão completo!)" : `(fica ${current + stamps}/${required})`}`;
    case "POINTS_DISCOUNT":
      return points ? `${prefix}: +${points} pts (fica ${Math.round(num(s.pointsBalance)) + points} pts)` : null;
    case "CASHBACK":
      return cashback ? `${prefix}: +${brl(cashback)} (fica ${brl(num(s.cashbackBalance) + cashback)})` : null;
    case "PROGRESSIVE_DISCOUNT":
      return stamps ? `${prefix}: +${stamps} pedido (fica ${current + stamps})` : null;
    case "HYBRID":
      return stamps || points ? `${prefix}: +${stamps} selo | +${points} pts` : null;
    default:
      return null;
  }
}

/**
 * Linhas "Cartão fidelidade" do comprovante do WhatsApp: saldo do cliente e quanto este pedido rende.
 * Sem programa ativo (a API manda null) não gera nada.
 */
export function formatLoyaltyWhatsAppLines(
  status?: OrderLoyaltyStatus | null,
  order?: { paymentStatus?: string | null; status?: string | null } | null,
): string[] {
  if (!status || !status.programType) return [];
  const balance = balanceLine(status);
  if (!balance) return [];
  const paid = order?.paymentStatus === "PAID" || order?.status === "COMPLETED";
  const pending = pendingLine(status, paid);
  return [`Cartão fidelidade: ${balance}`, ...(pending ? [pending] : [])];
}
