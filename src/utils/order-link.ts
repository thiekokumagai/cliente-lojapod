/**
 * O link do pedido do cliente vale 24 h. Depois disso a API responde 410 com só o número do pedido
 * (`code: "ORDER_LINK_EXPIRED"`), e a tela mostra "link expirado" com contato da loja.
 */
export const ORDER_LINK_EXPIRED_CODE = "ORDER_LINK_EXPIRED";

interface ApiErrorLike {
  status?: number;
  code?: string;
  orderNumber?: number | null;
}

export const isOrderLinkExpiredError = (err: unknown): boolean => {
  const e = err as ApiErrorLike | null;
  return !!e && (e.status === 410 || e.code === ORDER_LINK_EXPIRED_CODE);
};

export const expiredOrderNumber = (err: unknown): number | null =>
  (err as ApiErrorLike | null)?.orderNumber ?? null;
