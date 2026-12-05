import { Clock, MessageCircle } from "lucide-react";
import { useStoreSettings } from "@/hooks/useStoreSettings";
import { formatWhatsAppNumber } from "@/utils/phone";

interface OrderLinkExpiredProps {
  orderNumber: number | null;
}

/**
 * Link do pedido vencido (mais de 24 h). Mostra só o número do pedido, sem dados pessoais,
 * e um atalho para falar com a loja.
 */
export function OrderLinkExpired({ orderNumber }: OrderLinkExpiredProps) {
  const { data: settings } = useStoreSettings();
  const phone = formatWhatsAppNumber(settings?.phone);
  const label = orderNumber ? `pedido #${orderNumber}` : "seu pedido";
  const text = `Olá! Tenho uma dúvida sobre o ${label}.`;

  return (
    <div className="mx-auto max-w-md px-6 py-16 text-center" data-testid="order-link-expired">
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-muted">
        <Clock className="h-7 w-7 text-muted-foreground" aria-hidden="true" />
      </div>
      <h1 className="mt-4 text-xl font-bold text-foreground">Este link expirou</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Por segurança, o link do pedido vale por 24 horas.
        {orderNumber ? ` Dúvidas sobre o pedido #${orderNumber}? Fale com a loja.` : " Dúvidas sobre o seu pedido? Fale com a loja."}
      </p>
      {phone && (
        <a
          href={`https://wa.me/${phone}?text=${encodeURIComponent(text)}`}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-6 inline-flex items-center gap-2 rounded-xl bg-green-600 px-5 py-3 text-sm font-semibold text-white hover:bg-green-700"
        >
          <MessageCircle className="h-4 w-4" aria-hidden="true" />
          Falar com a loja no WhatsApp
        </a>
      )}
    </div>
  );
}

export default OrderLinkExpired;
