import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight, Copy, MessageCircle, Users } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useStoreSettings } from "@/hooks/useStoreSettings";
import {
  storeReferralsService,
  type MyReferralLinkResponse,
  type StoreReferralProgram,
} from "@/services/referrals";
import { prefersDarkText } from "@/utils/color";
import { buildReferralShareUrl, buildReferralWhatsAppText, openReferralWhatsAppShare } from "@/utils/referral";

/** Mesma chave que o checkout usa para lembrar o telefone do cliente. */
const SESSION_PHONE_KEY = "podemais-checkout-phone";

const formatPrice = (value: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value);

const formatPhone = (value: string) => {
  const digits = value.replace(/\D/g, "").slice(0, 11);
  if (digits.length <= 2) return digits ? `(${digits}` : "";
  if (digits.length <= 7) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7, 11)}`;
};

/** Espera curta depois da última tecla antes de buscar o link. */
const LOOKUP_DELAY_MS = 400;

const isValidPhone = (phone: string) => phone.replace(/\D/g, "").length >= 10;

const readStoredPhone = () => {
  try {
    return formatPhone(localStorage.getItem(SESSION_PHONE_KEY) ?? "");
  } catch {
    return "";
  }
};

/** Texto curto do que o cliente ganha, para a faixa. */
export function getReferralHeadline(program: Pick<StoreReferralProgram, "referrerRewardValue">): string {
  const reward = Number(program.referrerRewardValue || 0);
  return reward > 0 ? `Ganhe ${formatPrice(reward)} por amigo indicado` : "Indique amigos e ganhe";
}

/** O que o amigo ganha na 1ª compra, ou vazio quando a loja não dá desconto. */
export function getReferredBenefit(
  program: Pick<StoreReferralProgram, "referredDiscountType" | "referredDiscountValue">,
): string {
  const value = Number(program.referredDiscountValue || 0);
  if (value <= 0) return "";
  const amount = program.referredDiscountType === "PERCENT" ? `${value}%` : formatPrice(value);
  return `seu amigo ganha ${amount} de desconto na 1ª compra`;
}

function ReferralPanel({ program, storeName }: { program: StoreReferralProgram; storeName?: string | null }) {
  const [phone, setPhone] = useState(readStoredPhone);
  const [loading, setLoading] = useState(false);
  const [link, setLink] = useState<MyReferralLinkResponse | null | undefined>(undefined);
  const [copied, setCopied] = useState(false);

  // Sem botão: busca o link sozinho quando o telefone fica completo (já vem preenchido se foi usado
  // no checkout). Espera o cliente parar de digitar e descarta respostas de um número antigo.
  useEffect(() => {
    setLink(undefined);
    if (!isValidPhone(phone)) {
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    const timer = setTimeout(async () => {
      const res = await storeReferralsService.getMyLink(phone).catch(() => null);
      if (!active) return;
      setLink(res);
      setLoading(false);
    }, LOOKUP_DELAY_MS);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [phone]);

  const code = link?.eligible ? link.code : undefined;
  const shareUrl = code ? buildReferralShareUrl(code) : "";

  return (
    <div className="space-y-3">
      <input
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        aria-label="Seu WhatsApp"
        placeholder="(00) 00000-0000"
        value={phone}
        onChange={(e) => setPhone(formatPhone(e.target.value))}
        className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-base"
      />

      {loading && <p className="text-sm text-muted-foreground">Buscando seu link...</p>}

      {!loading && link !== undefined && !code && (
        <p className="text-sm text-muted-foreground">
          {link?.reason || "Faça seu primeiro pedido com este número para liberar seu link."}
        </p>
      )}

      {code && (
        <div className="space-y-2 rounded-2xl border border-border p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-muted-foreground">Seu código</span>
            <span className="rounded-lg border border-border px-2.5 py-1 font-mono text-sm font-bold">{code}</span>
          </div>
          <p className="break-all text-xs text-muted-foreground">{shareUrl}</p>
          {Number(link?.creditBalance || 0) > 0 && (
            <p className="text-xs font-semibold">Seu saldo: {formatPrice(Number(link?.creditBalance || 0))}</p>
          )}
          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(shareUrl).catch(() => {});
                setCopied(true);
                setTimeout(() => setCopied(false), 2500);
              }}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-border py-2.5 text-sm font-semibold"
            >
              <Copy className="h-4 w-4" />
              {copied ? "Copiado!" : "Copiar"}
            </button>
            <button
              type="button"
              onClick={() => openReferralWhatsAppShare(buildReferralWhatsAppText({ code, shareUrl, storeName, program }))}
              className="flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white"
            >
              <MessageCircle className="h-4 w-4" />
              WhatsApp
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

interface ReferralInviteBannerProps {
  className?: string;
}

/**
 * Acesso rápido ao Indique e Ganhe na vitrine: card claro no mesmo estilo do card de fidelidade,
 * que só aparece com o programa de indicação ativo. Ao tocar, abre uma gaveta com telefone, link, código, Copiar e WhatsApp.
 */
export default function ReferralInviteBanner({ className = "" }: ReferralInviteBannerProps) {
  const [open, setOpen] = useState(false);
  const { data: settings } = useStoreSettings();
  const { data: program } = useQuery({
    queryKey: ["store-referral-program"],
    queryFn: () => storeReferralsService.getProgram(),
    staleTime: 1000 * 60 * 5,
    retry: false,
  });

  if (!program?.isActive) return null;

  const referred = getReferredBenefit(program);
  // Círculo do ícone na cor da loja; o texto fica escuro em cor clara e branco em cor escura.
  const primaryColor = (settings as { primaryColor?: string | null } | undefined)?.primaryColor;
  const iconStyle = primaryColor
    ? { backgroundColor: primaryColor, color: prefersDarkText(primaryColor) ? "#0f172a" : "#ffffff" }
    : undefined;

  return (
    <div className={className}>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Indique e Ganhe"
        className="group flex min-h-[4.25rem] w-full items-center gap-3 rounded-2xl border border-border bg-card px-3 py-3 text-left text-card-foreground shadow-sm transition-colors hover:bg-muted/40 sm:px-4 impact:rounded-md impact:border-l-4 impact:border-l-primary impact:shadow-card"
      >
        <span
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground"
          style={iconStyle}
        >
          <Users className="h-5 w-5" strokeWidth={2.25} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-bold leading-tight text-foreground sm:text-base">Indique e Ganhe</span>
          <span className="mt-0.5 flex min-w-0 items-center gap-1.5 text-xs leading-tight text-muted-foreground">
            <span className="truncate">{getReferralHeadline(program)}</span>
            <span className="inline-flex shrink-0 items-center gap-0.5 font-semibold text-foreground underline-offset-2 group-hover:underline">
              Indicar
              <ChevronRight className="h-3.5 w-3.5" />
            </span>
          </span>
        </span>
      </button>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="bottom" className="max-h-[85vh] overflow-y-auto rounded-t-2xl">
          <SheetHeader className="mb-3 text-left">
            <SheetTitle>Indique e Ganhe</SheetTitle>
            <SheetDescription>
              {getReferralHeadline(program)}
              {referred ? `, e ${referred}` : ""}. Digite seu WhatsApp e o link aparece.
            </SheetDescription>
          </SheetHeader>
          {open && <ReferralPanel program={program} storeName={settings?.storeName} />}
        </SheetContent>
      </Sheet>
    </div>
  );
}
