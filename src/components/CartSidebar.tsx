import { useMemo, useState, useCallback, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import {
  X,
  Minus,
  Plus,
  Trash2,
  ShoppingBag,
  MapPin,
  Pencil,
  ChevronLeft,
  Check,
  User,
  Phone,
  Ticket,
  ChevronRight,
  Loader2,
  CreditCard,
  Wallet,
  Receipt,
  Store,
  Copy,
  MessageCircle,
  Clock,
  Info,
  Truck,
  QrCode,
  AlertCircle,
  Share2,
  Gift,
} from "lucide-react";
import { toast } from "sonner";
import { getMercadoPagoCheckout } from "@/lib/mercadopago";
import { useCart } from "@/contexts/CartContext";
import { useFreight } from "@/hooks/use-calculator-freight";
import { formatFreightDestinationAddress } from "@/utils/freight-address";
import { ordersService } from "@/services/orders";
import { rememberOrder } from "@/utils/my-orders";
import { saveOrderDeliveryEstimate } from "@/utils/order-delivery-estimate";
import { useStoreSettings } from "@/hooks/useStoreSettings";
import {
  getReservedStockInCart,
  getProductAvailableStock,
  validateCartStockAllocation,
} from "@/utils/cart-stock";
import { formatWhatsAppNumber } from "@/utils/phone";
import {
  storeReferralsService,
  type MyReferralLinkResponse,
  type StoreReferralProgram,
} from "@/services/referrals";
import {
  buildReferralShareUrl,
  buildReferralWhatsAppText,
  openReferralWhatsAppShare,
  clearReferralCode,
  computeClientReferralDiscount,
  getStoredReferralCode,
  normalizeReferralCode,
  saveReferralCode,
} from "@/utils/referral";


import AddressSearch, { type StructuredAddress } from "@/components/checkout/AddressSearch";
import SavedAddressesList from "@/components/checkout/SavedAddressesList";
import CartItemImage from "@/components/CartItemImage";
import LoyaltyCardWidget from "@/components/LoyaltyCardWidget";
import LoyaltyRedeemPromptModal from "@/components/LoyaltyRedeemPromptModal";
import {
  clearPersistedLoyaltyRedemption,
  getPersistedLoyaltyRedemptionPhone,
  loadPersistedLoyaltyRedemption,
  normalizeLoyaltyPhone,
  savePersistedLoyaltyRedemption,
} from "@/utils/loyalty-redemption-storage";
import { formatLoyaltyWhatsAppLines, type OrderLoyaltyStatus } from "@/utils/loyalty-status-lines";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { trackEvent, trackCustomEvent } from "@/components/FacebookPixel";
import { generatePixPayload } from "@/utils/pix";
import { sendCartContact } from "@/services/analytics";
import type { Product } from "@/data/products";
import { OrderBumpSection } from "@/components/cart/OrderBumpSection";
import ProductVariationModal from "@/components/ProductVariationModal";
import ProductDetailsModal from "@/components/ProductDetailsModal";
import { useIsMobile } from "@/hooks/use-mobile";
import { resolveEffectiveCartItem } from "@/utils/cart-lines";
import { getProductPath } from "@/utils/productUrl";

const SESSION_ADDRESS_KEY = "podemais-checkout-address";
const SESSION_ADDRESSES_KEY = "podemais-checkout-addresses";
const SESSION_NAME_KEY = "podemais-checkout-name";
const SESSION_PHONE_KEY = "podemais-checkout-phone";
const PIX_KEY = "(67) 99213-0201";
const PIX_HOLDER = "Wesley Thieko de Aguiar Kumagai";

const unmaskPixKey = (key: string, keyType?: string | null) => {
  if (!key) return "";
  const typeUpper = (keyType || "").toUpperCase();
  if (typeUpper === "CELULAR" || typeUpper === "TELEFONE" || typeUpper === "CPF" || typeUpper === "CNPJ" || typeUpper === "PHONE") {
    return key.replace(/\D/g, "");
  }
  if (/^[\d()\s.-]+$/.test(key.trim())) {
    return key.replace(/\D/g, "");
  }
  return key;
};

const pixKeyTypeTranslations: Record<string, string> = {
  PHONE: "Celular",
  CELULAR: "Celular",
  TELEFONE: "Celular",
  EMAIL: "E-mail",
  E_MAIL: "E-mail",
  CPF: "CPF",
  CNPJ: "CNPJ",
  RANDOM: "Chave Aleatória",
  EVP: "Chave Aleatória",
  ALEATORIA: "Chave Aleatória",
};

const translatePixKeyType = (type?: string | null) => {
  if (!type) return "Celular";
  const upper = type.toUpperCase();
  return pixKeyTypeTranslations[upper] || type;
};


const formatPrice = (price: number) => `R$ ${price.toFixed(2).replace(".", ",")}`;

const formatPhone = (value: string) => {
  const digits = value.replace(/\D/g, "").slice(0, 11);
  if (digits.length <= 2) return digits ? `(${digits}` : "";
  if (digits.length <= 7) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7, 11)}`;
};

const formatCurrencyInput = (value: string) => {
  const digits = value.replace(/\D/g, "");
  if (!digits) return "";
  const numberValue = Number(digits) / 100;
  return numberValue.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

const parseCurrencyInput = (value: string) => {
  const normalized = value.replace(/\./g, "").replace(",", ".");
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
};

/**
 * Destino do frete com os mesmos campos que o pedido grava (rua, número, bairro, cidade, UF, CEP).
 * O servidor confere o frete com esses campos; se o navegador medisse com outro texto, o valor divergiria.
 */
const freightDestinationFor = (addr: StructuredAddress, searchCity?: string | null) =>
  formatFreightDestinationAddress({
    street: addr.mainText || "",
    number: addr.number || "S/N",
    neighborhood: addr.secondaryText?.split(",")[0] || "Local",
    city: addr.city || searchCity || "Campo Grande",
    state: addr.state || "MS",
    cep: addr.cep || "00000-000",
  });

type PaymentMethod = "PIX" | "Cartão de Débito" | "Cartão de Crédito" | "Cartão de Crédito Online" | "Dinheiro" | "Vale refeição" | "Vale alimentação";
type CheckoutStep = "cart" | "delivery" | "payment" | "confirmation";
type CreditMode = "avista" | "parcelado";

type FinalizedOrder = {
  id: string;
  orderNumber: number;
  createdAt: string;
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  orderNote: string;
  paymentMethod: PaymentMethod;
  paymentLabel: string;
  deliveryFee: number;
  subtotal: number;
  total: number;
  pixDiscount: number;
  creditMode: CreditMode;
  creditInstallments: number;
  creditInterest: number;
  savedCouponCode: string;
  needsChange: string;
  changeFor: string;
  estimatedTimeStr?: string | null;
  redeemedReward?: { rewardType: string; rewardTitle: string } | null;
  /** Saldo de fidelidade do cliente e quanto o pedido rende (vem da API ao criar o pedido). */
  loyaltyStatus?: OrderLoyaltyStatus | null;
  loyaltyDiscount?: number;
  referralCodeUsed?: string | null;
  referralDiscount?: number;
  referralCreditUsed?: number;
  deliveryModality?: string;
  items: Array<{
    product: {
      id: string;
      name: string;
      image: string;
      price: number;
      variationGroup?: { name: string; options: { label: string; available: boolean }[] };
    };
    quantity: number;
    selectedVariation?: string;
  }>;
};

const STEPS: { key: CheckoutStep; label: string }[] = [
  { key: "cart", label: "Sacola" },
  { key: "delivery", label: "Entrega" },
  { key: "payment", label: "Pagamento" },
  { key: "confirmation", label: "Revisão" },
];

const StepIndicator = ({ currentStep }: { currentStep: CheckoutStep }) => {

  const currentIndex = STEPS.findIndex((s) => s.key === currentStep);

  return (
    <div className="flex items-center justify-between px-5 py-3">
      {STEPS.map((step, index) => {
        const isDone = index < currentIndex;
        const isActive = index === currentIndex;

        return (
          <div key={step.key} className="flex items-center gap-1">
            {index > 0 && (
              <div className={`mx-1 h-0.5 w-5 sm:w-10 ${isDone ? "bg-primary" : "bg-border"}`} />
            )}
            <div className="flex flex-col items-center gap-1">
              <div
                className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold impact:rounded-[3px] impact:font-black ${isDone || isActive ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
                  }`}
              >
                {isDone ? <Check className="h-3.5 w-3.5" /> : index + 1}
              </div>
              <span className={`text-[10px] font-medium ${isActive || isDone ? "text-primary" : "text-muted-foreground"}`}>
                {step.label}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
};

const CartSidebar = () => {
  const navigate = useNavigate();
  const { data: storeSettings, dataUpdatedAt: storeSettingsUpdatedAt, isFetching: isFetchingStoreSettings } = useStoreSettings();
  // Formas de pagamento só vêm de configurações confirmadas pela API nesta sessão.
  // O cache do localStorage tem dataUpdatedAt = 0 e pode estar desatualizado.
  const paymentSettings = storeSettingsUpdatedAt > 0 ? storeSettings : undefined;
  // Pix na maquininha: o cliente não vê chave, titular, copia e cola nem QR; paga na entrega ou retirada.
  const pixOnTerminal = paymentSettings?.paymentGateways?.pixOnTerminal === true;
  // Mercado Pago no checkout online: Pix com QR Code e cartão pela tela do Mercado Pago
  const mpCheckout = getMercadoPagoCheckout(paymentSettings?.paymentGateways);
  const { calculate } = useFreight();
  const {
    items,
    isCartOpen,
    isFinishModalOpen,
    setIsFinishModalOpen,
    isStoreClosedModalOpen,
    setIsCartOpen,
    updateQuantity,
    removeFromCart,
    totalPrice,
    totalItems,
    addOrder,
    clearCart,
  } = useCart();



  const hasPromoItems = useMemo(() => items.some((item) => item.product.isPromo), [items]);

  const pixDiscountPercent = useMemo(() => {
    const rule = storeSettings?.paymentRules?.find((r) => r.paymentMethod === 'pix' && r.type === 'discount');
    return rule ? rule.value : 0;
  }, [storeSettings]);

  const debitFeePercent = useMemo(() => {
    const rule = storeSettings?.paymentRules?.find((r) => r.paymentMethod === 'debit' && r.type === 'charge');
    return (rule && rule.passedToCustomer !== false) ? rule.value : 0;
  }, [storeSettings]);

  const creditInstallmentsOptions = useMemo(() => {
    const rules = storeSettings?.paymentRules?.filter(r => r.paymentMethod === 'credit' && r.type === 'charge') || [];
    const options: { value: number; interest: number }[] = [];
    
    if (rules.length > 0) {
      rules.sort((a, b) => (a.parcelaMin || 0) - (b.parcelaMin || 0));

      rules.forEach(rule => {
         const min = rule.parcelaMin !== undefined && rule.parcelaMin !== null && rule.parcelaMin > 0 ? rule.parcelaMin : 1;
         const max = rule.parcelaMax !== undefined && rule.parcelaMax !== null && rule.parcelaMax > 0 ? rule.parcelaMax : min;
         const interest = rule.passedToCustomer !== false ? rule.value : 0; 
         
         for (let i = min; i <= max; i++) {
             if (!options.find(o => o.value === i)) {
                 options.push({ value: i, interest: interest });
             }
         }
      });
    }

    if (!options.find(o => o.value === 1)) {
      options.push({ value: 1, interest: 0 });
    }

    return options.sort((a, b) => a.value - b.value);
  }, [storeSettings]);

  const [step, setStep] = useState<CheckoutStep>("cart");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [structuredAddress, setStructuredAddress] = useState<StructuredAddress | null>(null);
  const [savedAddresses, setSavedAddresses] = useState<StructuredAddress[]>([]);
  const [editingAddress, setEditingAddress] = useState<StructuredAddress | null>(null);
  const [isAddressModalOpen, setIsAddressModalOpen] = useState(false);
  const [isContactModalOpen, setIsContactModalOpen] = useState(false);
  const [isCouponModalOpen, setIsCouponModalOpen] = useState(false);
  const [isNoteModalOpen, setIsNoteModalOpen] = useState(false);
  const [isCashModalOpen, setIsCashModalOpen] = useState(false);
  const [isCreditModalOpen, setIsCreditModalOpen] = useState(false);
  const [isShowingSavedAddresses, setIsShowingSavedAddresses] = useState(false);
  const [deliveryFee, setDeliveryFee] = useState<number | null>(0);
  const [deliveryDistanceKm, setDeliveryDistanceKm] = useState<number | null>(null);
  const [deliveryEstimatedTime, setDeliveryEstimatedTime] = useState<string | null>(null);
  const [deliveryError, setDeliveryError] = useState<string>("");
  const [orderNote, setOrderNote] = useState("");
  const [isCalculatingFee, setIsCalculatingFee] = useState(false);
  const [isEditingContact, setIsEditingContact] = useState(true);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod | null>(null);
  const [creditMode, setCreditMode] = useState<CreditMode>("avista");
  const [creditInstallments, setCreditInstallments] = useState(1);
  const [needsChange, setNeedsChange] = useState("não");
  const [changeFor, setChangeFor] = useState("");
  const [tempChangeFor, setTempChangeFor] = useState("");
  const [couponCode, setCouponCode] = useState("");
  const [savedCouponCode, setSavedCouponCode] = useState("");
  const [isEditingCoupon, setIsEditingCoupon] = useState(false);
  const [couponData, setCouponData] = useState<{ discountAmount: number; type: string; coupon?: any } | null>(null);
  const [isValidatingCoupon, setIsValidatingCoupon] = useState(false);
  const [hasCopiedPix, setHasCopiedPix] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [blockedPhoneError, setBlockedPhoneError] = useState<string | null>(null);
  const [finalizedOrder, setFinalizedOrder] = useState<FinalizedOrder | null>(null);
  const [redeemedReward, setRedeemedReward] = useState<{ rewardType: string; rewardTitle: string } | null>(null);
  const [loyaltyDiscount, setLoyaltyDiscount] = useState<number>(0);

  // Restaura resgate salvo no F5 (se telefone bater e carrinho tiver itens) e limpa se trocar de telefone ou esvaziar carrinho
  useEffect(() => {
    if (totalItems === 0) {
      if (!isFinishModalOpen) {
        clearPersistedLoyaltyRedemption();
        clearPersistedLoyaltyRedemption();
        setRedeemedReward(null);
        setLoyaltyDiscount(0);
      }
      return;
    }

    const cleanPhone = normalizeLoyaltyPhone(phone);
    if (cleanPhone.length < 10) return;

    const persistedPhone = getPersistedLoyaltyRedemptionPhone();
    if (persistedPhone && persistedPhone !== cleanPhone) {
      clearPersistedLoyaltyRedemption();
      clearPersistedLoyaltyRedemption();
      setRedeemedReward(null);
      setLoyaltyDiscount(0);
      return;
    }

    if (!redeemedReward) {
      const restored = loadPersistedLoyaltyRedemption(cleanPhone);
      if (restored) {
        setRedeemedReward(restored.redeemedReward);
        setLoyaltyDiscount(restored.loyaltyDiscount);
      }
    }
  }, [phone, totalItems, isFinishModalOpen, redeemedReward]);

  // Persiste seleção de resgate sempre que estiver ativa com telefone válido
  useEffect(() => {
    const cleanPhone = normalizeLoyaltyPhone(phone);
    if (redeemedReward && cleanPhone.length >= 10 && totalItems > 0) {
      savePersistedLoyaltyRedemption(cleanPhone, redeemedReward, loyaltyDiscount);
    }
  }, [phone, redeemedReward, loyaltyDiscount, totalItems]);
  const [referralProgram, setReferralProgram] = useState<StoreReferralProgram | null>(null);
  const [referralCodeInput, setReferralCodeInput] = useState<string>(() => getStoredReferralCode());
  const [appliedReferralCode, setAppliedReferralCode] = useState<string>("");
  const [referralValidationError, setReferralValidationError] = useState<string>("");
  const [isValidatingReferral, setIsValidatingReferral] = useState(false);
  const [myReferralCreditBalance, setMyReferralCreditBalance] = useState<number>(0);
  const [useReferralCredit, setUseReferralCredit] = useState<boolean>(false);
  const [finishReferralLink, setFinishReferralLink] = useState<MyReferralLinkResponse | null>(null);
  const [copiedFinishRefLink, setCopiedFinishRefLink] = useState(false);
  const [deliveryModality, setDeliveryModality] = useState<"DELIVERY" | "STORE_PICKUP">("DELIVERY");
  const [bumpProductModal, setBumpProductModal] = useState<Product | null>(null);
  const [bumpSelectedVariation, setBumpSelectedVariation] = useState<string | null>(null);
  // Oferta com montagem: no celular abre a tela do produto por cima do carrinho; no desktop vai para a página
  const [bumpDetailsProduct, setBumpDetailsProduct] = useState<Product | null>(null);
  const isMobileLayout = useIsMobile();
  const openBumpProductDetails = (product: Product) => {
    if (isMobileLayout) {
      setBumpDetailsProduct(product);
      return;
    }
    setIsCartOpen(false);
    navigate(getProductPath(product));
  };
  const previousTotalItems = useRef(totalItems);

  // Verifica se o telefone está na block list
  useEffect(() => {
    const rawDigits = phone.replace(/\D/g, "");
    if (rawDigits.length >= 10 && step === "confirmation") {
      let isMounted = true;
      ordersService.checkPhoneBlocked(phone).then(res => {
        if (isMounted) {
          if (res?.isBlocked) {
            setBlockedPhoneError("Não foi possível finalizar o pedido. Este número de telefone está bloqueado para compras.");
          } else {
            setBlockedPhoneError(null);
          }
        }
      }).catch(() => {});
      return () => { isMounted = false; };
    } else if (rawDigits.length < 10) {
      setBlockedPhoneError(null);
    }
  }, [phone, step]);

  const promoMethodLabels: Record<string, string> = {
    pix: "PIX",
    debit: "Cartão de Débito",
    credit: "Cartão de Crédito",
    cash: "Dinheiro",
    meal_voucher: "Vale refeição",
    food_voucher: "Vale alimentação",
  };
  const promoPaymentMethods = storeSettings?.promoPaymentMethods ?? ["pix"];
  const promoMethodNames = promoPaymentMethods.map((m) => promoMethodLabels[m]).filter(Boolean);
  const promoMethodsText =
    promoMethodNames.length === 0
      ? "em nenhuma forma de pagamento"
      : promoMethodNames.length === 1
        ? `apenas no ${promoMethodNames[0]}`
        : `em ${promoMethodNames.slice(0, -1).join(", ")} e ${promoMethodNames[promoMethodNames.length - 1]}`;

  // O preço promocional é mantido se a forma de pagamento estiver permitida pela loja
  const isPromoAllowedFor = (method: PaymentMethod | null) => {
    if (method === null) return true;
    const key =
      method === "PIX" ? "pix"
      : method === "Cartão de Débito" ? "debit"
      : method === "Cartão de Crédito" || method === "Cartão de Crédito Online" ? "credit"
      : method === "Dinheiro" ? "cash"
      : method === "Vale refeição" ? "meal_voucher"
      : "food_voucher";
    return promoPaymentMethods.includes(key);
  };

  const effectiveItems = useMemo(() => {
    const promoAllowed = isPromoAllowedFor(paymentMethod);
    return items.map((item) => resolveEffectiveCartItem(item, promoAllowed));
  }, [items, paymentMethod, storeSettings?.promoPaymentMethods]);

  const effectiveTotalPrice = useMemo(() => {
    return effectiveItems.reduce((acc, item) => acc + item.product.price * item.quantity, 0);
  }, [effectiveItems]);
  useEffect(() => {
    const storedAddress = localStorage.getItem(SESSION_ADDRESS_KEY);
    const storedAddresses = localStorage.getItem(SESSION_ADDRESSES_KEY);
    const storedName = localStorage.getItem(SESSION_NAME_KEY) ?? "";
    const storedPhone = localStorage.getItem(SESSION_PHONE_KEY) ?? "";
    if (storedAddresses) {
      try {
        const parsedAddresses = JSON.parse(storedAddresses) as StructuredAddress[];
        setSavedAddresses(parsedAddresses);
      } catch {
        setSavedAddresses([]);
      }
    }
    if (storedAddress) {
      try {
        const parsed = JSON.parse(storedAddress) as StructuredAddress;
        setStructuredAddress(parsed);

        const fullDest = freightDestinationFor(parsed, storeSettings?.searchCity);
        calculate(fullDest, effectiveTotalPrice).then((result) => {
          if (!result) return;
          if (result.error) {
            setDeliveryFee(0);
            setDeliveryDistanceKm(result.distanceKm ?? null);
            setDeliveryEstimatedTime(null);
            setDeliveryError(result.error || "");
            return;
          }
          
          setDeliveryFee(result.freightPrice);
          setDeliveryDistanceKm(result.distanceKm ?? null);
          setDeliveryEstimatedTime((result as any).estimatedTimeStr || null);
          setDeliveryError("");
        });
      } catch {
      }
    }

    if (storedName) setName(storedName);
    if (storedPhone) setPhone(storedPhone);
    if (storedName && storedPhone) setIsEditingContact(false);
  }, [calculate]);

  useEffect(() => {
    if (!isCartOpen && !isFinishModalOpen) {
      setStep("cart");
      setPaymentMethod(null);
      setCreditMode("avista");
      setCreditInstallments(1);
      setNeedsChange("não");
      setChangeFor("");
      setTempChangeFor("");
      setEditingAddress(null);
      setIsAddressModalOpen(false);
      setIsShowingSavedAddresses(false);
      setHasCopiedPix(false);
    }
  }, [isCartOpen, isFinishModalOpen]);

  useEffect(() => {
    if (!isCartOpen) return;

    const storedPhone = localStorage.getItem(SESSION_PHONE_KEY);
    if (storedPhone && !phone) {
      setPhone(storedPhone);
    }

    const originalBodyOverflow = document.body.style.overflow;
    const originalHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = originalBodyOverflow;
      document.documentElement.style.overflow = originalHtmlOverflow;
    };
  }, [isCartOpen]);

  useEffect(() => {
    if (previousTotalItems.current > 0 && totalItems === 0) {
      setStep("cart");
    }
    previousTotalItems.current = totalItems;
  }, [totalItems]);


  const paymentOptions = useMemo(() => {
    const options: {
      value: PaymentMethod;
      title: string;
      subtitle: string;
      icon: any;
      highlight?: string;
    }[] = [];
    
    // Sem configurações confirmadas, nenhuma forma é exibida (nunca liberar tudo por padrão)
    const pixEnabled = !!paymentSettings?.pixEnabled;
    const debitEnabled = !!paymentSettings?.payOnDeliveryCardDebit;
    const creditEnabled = !!paymentSettings?.payOnDeliveryCardCredit;
    const cashEnabled = !!paymentSettings?.payOnDeliveryCash;
    const mealVoucherEnabled = !!(paymentSettings as any)?.payOnDeliveryMealVoucher;
    const foodVoucherEnabled = !!(paymentSettings as any)?.payOnDeliveryFoodVoucher;

    if (pixEnabled || mpCheckout.pix) {
      options.push({
        value: "PIX",
        title: "Pix",
        subtitle: pixOnTerminal
          ? (pixDiscountPercent > 0 ? `Pague no Pix na maquininha, com ${pixDiscountPercent}% de desconto` : "Pague no Pix na maquininha, na entrega ou retirada")
          : (pixDiscountPercent > 0 ? `Pagamento instantâneo com ${pixDiscountPercent}% de desconto` : "Pagamento instantâneo"),
        icon: Wallet,
        highlight: pixDiscountPercent > 0 ? `${pixDiscountPercent}% OFF` : undefined,
      });
    }
    if (debitEnabled) {
      options.push({
        value: "Cartão de Débito",
        title: "Cartão de débito",
        subtitle: "Pague na entrega",
        icon: CreditCard,
      });
    }
    if (creditEnabled) {
      options.push({
        value: "Cartão de Crédito",
        title: "Cartão de crédito",
        subtitle: "Pague na entrega (Maquininha)",
        icon: CreditCard,
      });
    }

    // Verificar se a loja possui gateway de pagamento online ativo
    const onlineGateways = (paymentSettings as any)?.paymentGateways || {};
    const onlineCreditEnabled = !!(
      (onlineGateways.infinitepay?.enabled && onlineGateways.infinitepay?.acceptCreditCard) ||
      (onlineGateways.mercadopago?.enabled && onlineGateways.mercadopago?.acceptCreditCard) ||
      (onlineGateways.asaas?.enabled && onlineGateways.asaas?.acceptCreditCard)
    );

    if (onlineCreditEnabled) {
      options.push({
        value: "Cartão de Crédito Online",
        title: "Cartão de Crédito Online",
        subtitle: mpCheckout.card ? "Pague com segurança agora (Mercado Pago)" : "Pague com segurança agora (InfinitePay)",
        icon: CreditCard,
        highlight: "Online",
      });
    }
    if (cashEnabled) {
      options.push({
        value: "Dinheiro",
        title: "Dinheiro",
        subtitle: "Leve troco se precisar",
        icon: Receipt,
      });
    }
    if (mealVoucherEnabled) {
      options.push({
        value: "Vale refeição",
        title: "Vale refeição",
        subtitle: "Pague na entrega (Maquininha)",
        icon: CreditCard,
      });
    }
    if (foodVoucherEnabled) {
      options.push({
        value: "Vale alimentação",
        title: "Vale alimentação",
        subtitle: "Pague na entrega (Maquininha)",
        icon: CreditCard,
      });
    }
    return options;
  }, [paymentSettings, hasPromoItems, pixDiscountPercent, pixOnTerminal, mpCheckout.pix, mpCheckout.card]);

  useEffect(() => {
    if (paymentMethod && !paymentOptions?.find(opt => opt.value === paymentMethod)) {
      setPaymentMethod(null);
    }
  }, [paymentOptions, paymentMethod]);

  const nonPromoItemsTotal = useMemo(() => {
    return items.reduce((acc, item) => {
      const isPromo = item.product.isPromo || (item.product.oldPrice !== undefined && item.product.oldPrice > 0);
      if (isPromo) return acc;
      
      const itemPrice = (paymentMethod !== "PIX" && paymentMethod !== null && item.product.oldPrice)
        ? item.product.oldPrice
        : item.product.price;
        
      return acc + itemPrice * item.quantity;
    }, 0);
  }, [items, paymentMethod]);

  const computedCouponDiscount = useMemo(() => {
    if (!couponData) return 0;
    const coupon = couponData.coupon;
    if (!coupon) {
      return couponData.type !== 'FREE_SHIPPING' ? (couponData.discountAmount || 0) : 0;
    }
    const applicableTotal = coupon.applyToPromotionalItems
      ? effectiveTotalPrice
      : nonPromoItemsTotal;

    if (applicableTotal <= 0 && coupon.type !== 'FREE_SHIPPING') {
      return 0;
    }

    if (coupon.minOrderValue && effectiveTotalPrice < Number(coupon.minOrderValue)) {
      return 0;
    }

    if (coupon.type === 'FREE_SHIPPING') {
      return 0;
    }

    if (coupon.type === 'VALUE') {
      return Math.min(Number(coupon.value) || 0, applicableTotal);
    }

    if (coupon.type === 'PERCENTAGE') {
      return Math.min((applicableTotal * (Number(coupon.value) || 0)) / 100, applicableTotal);
    }

    return 0;
  }, [couponData, effectiveTotalPrice, nonPromoItemsTotal]);

  const isFreeShippingBySettings = useMemo(() => {
    if (!storeSettings?.freeShippingEnabled) return false;
    const minValue = Number(storeSettings.freeShippingMinValue);
    if (isNaN(minValue) || minValue <= 0) return false;
    return effectiveTotalPrice >= minValue;
  }, [storeSettings?.freeShippingEnabled, storeSettings?.freeShippingMinValue, effectiveTotalPrice]);
  const freeShippingSettings = useMemo(() => {
    if (!storeSettings?.freeShippingEnabled) return null;
    const minVal = Number(storeSettings.freeShippingMinValue);
    if (isNaN(minVal) || minVal <= 0) return null;

    const remaining = Math.max(0, minVal - effectiveTotalPrice);
    const progress = Math.min(100, Math.round((effectiveTotalPrice / minVal) * 100));
    const achieved = effectiveTotalPrice >= minVal;

    return {
      minVal,
      remaining,
      progress,
      achieved,
    };
  }, [storeSettings?.freeShippingEnabled, storeSettings?.freeShippingMinValue, effectiveTotalPrice]);

  const minOrderSettings = useMemo(() => {
    if (!storeSettings?.minOrderEnabled) return null;
    const minVal = Number(storeSettings.minOrderValue);
    if (isNaN(minVal) || minVal <= 0) return null;

    const remaining = Math.max(0, Math.round((minVal - effectiveTotalPrice) * 100) / 100);
    const progress = Math.min(100, Math.round((effectiveTotalPrice / minVal) * 100));
    const achieved = effectiveTotalPrice + 0.005 >= minVal;

    return {
      minVal,
      remaining,
      progress,
      achieved,
    };
  }, [storeSettings?.minOrderEnabled, storeSettings?.minOrderValue, effectiveTotalPrice]);

  const isFreeShippingByCoupon = useMemo(() => {
    if (couponData?.type === 'FREE_SHIPPING') {
      const coupon = couponData.coupon;
      if (coupon) {
        if (coupon.minOrderValue && effectiveTotalPrice < Number(coupon.minOrderValue)) return false;
        if (!coupon.applyToPromotionalItems && nonPromoItemsTotal <= 0) return false;
      }
      return true;
    }
    return false;
  }, [couponData, effectiveTotalPrice, nonPromoItemsTotal]);

  const isFreeShippingApplicable = !deliveryError && (isFreeShippingByCoupon || isFreeShippingBySettings);

  useEffect(() => {
    let active = true;
    storeReferralsService.getProgram().then((prog) => {
      if (active && prog) setReferralProgram(prog);
    });
    return () => {
      active = false;
    };
  }, [isCartOpen]);

  const handleApplyReferralCode = useCallback(
    async (rawCode?: string, silent = false) => {
      const code = normalizeReferralCode(rawCode ?? referralCodeInput);
      if (!code) {
        setAppliedReferralCode("");
        setReferralValidationError("");
        return;
      }
      setIsValidatingReferral(true);
      setReferralValidationError("");
      try {
        const res = await storeReferralsService.validateCode(code, phone);
        if (res.valid && res.code) {
          setAppliedReferralCode(res.code);
          setReferralCodeInput(res.code);
          saveReferralCode(res.code);
          if (!silent) toast.success(`Código de indicação ${res.code} aplicado!`);
        } else {
          setAppliedReferralCode("");
          const msg = res.reason || "Código de indicação inválido.";
          setReferralValidationError(msg);
          if (!silent) toast.error(msg);
        }
      } catch {
        setAppliedReferralCode("");
        if (!silent) toast.error("Erro ao validar código de indicação.");
      } finally {
        setIsValidatingReferral(false);
      }
    },
    [referralCodeInput, phone],
  );

  useEffect(() => {
    if (!referralProgram?.isActive) return;
    const stored = getStoredReferralCode();
    if (stored && !appliedReferralCode) {
      setReferralCodeInput(stored);
      handleApplyReferralCode(stored, true);
    }
  }, [referralProgram?.isActive]);

  useEffect(() => {
    const cleanPhone = phone.replace(/\D/g, "");
    if (!referralProgram?.isActive || cleanPhone.length < 10) {
      setMyReferralCreditBalance(0);
      setUseReferralCredit(false);
      return;
    }
    let active = true;
    storeReferralsService.getMyLink(cleanPhone).then((res) => {
      if (!active) return;
      const bal = res?.eligible ? Number(res.creditBalance || 0) : 0;
      setMyReferralCreditBalance(bal);
      if (bal <= 0) setUseReferralCredit(false);
    });
    if (appliedReferralCode) {
      handleApplyReferralCode(appliedReferralCode, true);
    }
    return () => {
      active = false;
    };
  }, [phone, referralProgram?.isActive]);

  const couponDiscountAmount = computedCouponDiscount;
  const referralDiscountAmount = useMemo(() => {
    if (!referralProgram?.isActive || !appliedReferralCode) return 0;
    return computeClientReferralDiscount(effectiveTotalPrice, referralProgram);
  }, [referralProgram, appliedReferralCode, effectiveTotalPrice]);

  const referralCreditAmount = useMemo(() => {
    if (!useReferralCredit || myReferralCreditBalance <= 0) return 0;
    const maxUsable = Math.max(
      0,
      effectiveTotalPrice -
        couponDiscountAmount -
        (loyaltyDiscount || 0) -
        referralDiscountAmount,
    );
    return Math.round(Math.min(myReferralCreditBalance, maxUsable) * 100) / 100;
  }, [
    useReferralCredit,
    myReferralCreditBalance,
    effectiveTotalPrice,
    couponDiscountAmount,
    loyaltyDiscount,
    referralDiscountAmount,
  ]);

  const totalAfterCoupon = Math.max(
    0,
    effectiveTotalPrice -
      couponDiscountAmount -
      (loyaltyDiscount || 0) -
      referralDiscountAmount -
      referralCreditAmount,
  );
  const effectiveDeliveryFee = deliveryModality === "STORE_PICKUP" ? 0 : (isFreeShippingApplicable ? 0 : (deliveryFee || 0));

  const getDeliveryFeeDisplay = () => {
    if (deliveryModality === "STORE_PICKUP") return "Retirada na loja";
    if (deliveryError) return <span className="text-destructive font-semibold">Fora da área</span>;
    if (isFreeShippingApplicable || deliveryFee === 0) return <span className="text-primary font-bold">Grátis</span>;
    if (deliveryFee === null) return "A combinar";
    return formatPrice(deliveryFee);
  };

  // Valores separados na etapa Entrega (mesma conta do Resumo, antes dos ajustes da forma de pagamento)
  const renderDeliveryStepBreakdown = () => (
    <div className="space-y-1.5 text-sm" data-testid="delivery-step-summary">
      <div className="flex justify-between">
        <span className="text-muted-foreground">Subtotal</span>
        <span className="font-medium text-foreground">{formatPrice(effectiveTotalPrice)}</span>
      </div>
      {savedCouponCode && couponDiscountAmount > 0 && (
        <div className="flex justify-between text-primary">
          <span>Cupom ({savedCouponCode})</span>
          <span className="font-medium">-{formatPrice(couponDiscountAmount)}</span>
        </div>
      )}
      {loyaltyDiscount > 0 && (
        <div className="flex justify-between text-emerald-600 font-bold">
          <span>Fidelidade</span>
          <span className="font-medium">-{formatPrice(loyaltyDiscount)}</span>
        </div>
      )}
      {referralDiscountAmount > 0 && (
        <div className="flex justify-between text-emerald-600 font-bold">
          <span>Indicação ({appliedReferralCode})</span>
          <span className="font-medium">-{formatPrice(referralDiscountAmount)}</span>
        </div>
      )}
      {referralCreditAmount > 0 && (
        <div className="flex justify-between text-emerald-600 font-bold">
          <span>Saldo Indique e Ganhe</span>
          <span className="font-medium">-{formatPrice(referralCreditAmount)}</span>
        </div>
      )}
      {/* Sem endereço a taxa ainda não foi calculada: não mostra "Grátis" nem R$ 0,00 */}
      {isAddressValid && (
        <div className="flex justify-between">
          <span className="text-muted-foreground">Entrega</span>
          <span className="font-medium text-foreground">{getDeliveryFeeDisplay()}</span>
        </div>
      )}
    </div>
  );

  const pixDiscountBase = Math.min(nonPromoItemsTotal, totalAfterCoupon);
  const pixDiscount = useMemo(() => pixDiscountBase * (pixDiscountPercent / 100), [pixDiscountBase, pixDiscountPercent]);
  const totalWithPixDiscount = useMemo(() => totalAfterCoupon - pixDiscount, [totalAfterCoupon, pixDiscount]);
  const effectiveCreditInstallments = paymentMethod === "Cartão de Crédito" && creditMode === "parcelado" ? creditInstallments : 1;
  const selectedInstallment =
    creditInstallmentsOptions.find((installment) => installment.value === effectiveCreditInstallments) ?? creditInstallmentsOptions[0];

  const creditInterestAmount = useMemo(() => {
    if (paymentMethod !== "Cartão de Crédito") return 0;
    return (totalAfterCoupon + effectiveDeliveryFee) * (selectedInstallment.interest / 100);
  }, [paymentMethod, selectedInstallment.interest, totalAfterCoupon, effectiveDeliveryFee]);

  const debitInterestAmount = useMemo(() => {
    if (paymentMethod !== "Cartão de Débito") return 0;
    return (totalAfterCoupon + effectiveDeliveryFee) * (debitFeePercent / 100);
  }, [paymentMethod, debitFeePercent, totalAfterCoupon, effectiveDeliveryFee]);

  const voucherFeePercent = useMemo(() => {
    if (paymentMethod !== "Vale refeição" && paymentMethod !== "Vale alimentação") return 0;
    const method = paymentMethod === "Vale refeição" ? 'meal_voucher' : 'food_voucher';
    const rule = storeSettings?.paymentRules?.find((r) => r.paymentMethod === method && r.type === 'charge');
    return (rule && rule.passedToCustomer !== false) ? rule.value : 0;
  }, [storeSettings, paymentMethod]);

  const voucherInterestAmount = useMemo(() => {
    if (voucherFeePercent <= 0) return 0;
    return (totalAfterCoupon + effectiveDeliveryFee) * (voucherFeePercent / 100);
  }, [voucherFeePercent, totalAfterCoupon, effectiveDeliveryFee]);

  const cardSurchargeAmount = useMemo(() => {
    if (paymentMethod === "Cartão de Crédito") return creditInterestAmount;
    if (paymentMethod === "Cartão de Débito") return debitInterestAmount;
    if (paymentMethod === "Vale refeição" || paymentMethod === "Vale alimentação") return voucherInterestAmount;
    return 0;
  }, [paymentMethod, creditInterestAmount, debitInterestAmount, voucherInterestAmount]);

  const discountedProductsTotal = useMemo(() => {
    if (paymentMethod === "PIX") return totalWithPixDiscount;
    return totalAfterCoupon;
  }, [paymentMethod, totalWithPixDiscount, totalAfterCoupon]);

  const finalTotal = discountedProductsTotal + effectiveDeliveryFee + cardSurchargeAmount;
  const parsedChangeFor = parseCurrencyInput(changeFor);
  const isChangeEnough = parsedChangeFor >= finalTotal;
  const isNameValid = useMemo(() => {
    const words = name.trim().split(/\s+/).filter(Boolean);
    return words.length >= 2 && words.filter((w) => w.length >= 2).length >= 2;
  }, [name]);
  const isContactValid = isNameValid && phone.replace(/\D/g, "").length >= 10;

  // Carrinho abandonado: com nome e telefone já confirmados (não a cada tecla) e itens no carrinho,
  // a loja recebe o contato para poder chamar no WhatsApp. O servidor valida e guarda.
  useEffect(() => {
    if (isEditingContact || !isContactValid || totalItems === 0) return;
    const timer = setTimeout(() => {
      void sendCartContact(name.trim(), phone);
    }, 1500);
    return () => clearTimeout(timer);
  }, [isEditingContact, isContactValid, name, phone, totalItems]);

  const isAddressValid = deliveryModality === "STORE_PICKUP" || structuredAddress !== null;
  const hasValidDeliveryFee =
    deliveryModality === "STORE_PICKUP" ||
    (!deliveryError && (isFreeShippingApplicable || deliveryFee === null || deliveryFee >= 0));

  const savedAddressDisplay = useMemo(() => {
    if (!structuredAddress) return "";
    const parts = [structuredAddress.mainText, structuredAddress.number, structuredAddress.secondaryText];
    if (structuredAddress.complement) parts.push(`Complemento: ${structuredAddress.complement}`);
    if (structuredAddress.reference) parts.push(`Referência: ${structuredAddress.reference}`);
    return parts.filter(Boolean).join(", ");
  }, [structuredAddress]);

  const paymentLabel =
    paymentMethod === "PIX"
      ? "Pix"
      : paymentMethod === "Cartão de Débito"
        ? "Cartão de Débito"
        : paymentMethod === "Cartão de Crédito"
          ? creditMode === "parcelado"
            ? `Cartão de Crédito (Entrega) - ${effectiveCreditInstallments}x`
            : "Cartão de Crédito (Entrega) à vista"
          : paymentMethod === "Cartão de Crédito Online"
            ? `Cartão de Crédito Online (${mpCheckout.card ? "Mercado Pago" : "InfinitePay"})`
            : paymentMethod === "Dinheiro"
              ? "Dinheiro"
              : paymentMethod === "Vale refeição"
                ? "Vale refeição (Entrega)"
                : paymentMethod === "Vale alimentação"
                  ? "Vale alimentação (Entrega)"
                  : "-";

  const persistAddresses = (addresses: StructuredAddress[]) => {
    setSavedAddresses(addresses);
    localStorage.setItem(SESSION_ADDRESSES_KEY, JSON.stringify(addresses));
  };

  const calculateDeliveryFee = useCallback(
    async (addr: StructuredAddress) => {
      setIsCalculatingFee(true);
      setDeliveryError("");

      try {
        const fullDest = freightDestinationFor(addr, storeSettings?.searchCity);
        const result = await calculate(fullDest, effectiveTotalPrice);

        if (result.error) {
          setDeliveryFee(0);
          setDeliveryDistanceKm(result.distanceKm ?? null);
          setDeliveryEstimatedTime(null);
          setDeliveryError(result.error);
          toast.info(result.error);
          return;
        }
        setDeliveryFee(result.freightPrice);
        setDeliveryDistanceKm(result.distanceKm ?? null);
        setDeliveryEstimatedTime((result as any).estimatedTimeStr || null);
        setDeliveryError("");
      } catch {
        setDeliveryFee(0);
        setDeliveryDistanceKm(null);
        setDeliveryEstimatedTime(null);
        setDeliveryError("Não foi possível calcular a entrega.");
      } finally {
        setIsCalculatingFee(false);
      }
    },
    [calculate, storeSettings?.searchCity]
  );

  const hasSelectedPaymentMethod = paymentMethod !== null;
  const isPaymentValid =
    hasSelectedPaymentMethod &&
    (paymentMethod !== "Dinheiro" || needsChange === "não" || (changeFor.trim().length > 0 && isChangeEnough));
  const closeCart = useCallback(() => setIsCartOpen(false), [setIsCartOpen]);

  const handleNameChange = (value: string) => {
    setName(value);
    localStorage.setItem(SESSION_NAME_KEY, value);
  };

  const handlePhoneChange = (value: string) => {
    const formattedPhone = formatPhone(value);
    setPhone(formattedPhone);
    localStorage.setItem(SESSION_PHONE_KEY, formattedPhone);
  };

  const handleSaveAddress = useCallback((addr: StructuredAddress) => {
    const nextAddress = {
      ...addr,
      id: addr.id || crypto.randomUUID(),
    };

    const nextAddresses = [...savedAddresses.filter((item) => item.id !== nextAddress.id), nextAddress];
    persistAddresses(nextAddresses);
    setStructuredAddress(nextAddress);
    localStorage.setItem(SESSION_ADDRESS_KEY, JSON.stringify(nextAddress));
    setEditingAddress(null);
    setIsAddressModalOpen(false);
    setIsShowingSavedAddresses(false);
    calculateDeliveryFee(nextAddress);
  }, [calculateDeliveryFee, savedAddresses]);

  const handleSelectSavedAddress = useCallback((addr: StructuredAddress) => {
    setStructuredAddress(addr);
    localStorage.setItem(SESSION_ADDRESS_KEY, JSON.stringify(addr));
    setEditingAddress(null);
    setIsAddressModalOpen(false);
    setIsShowingSavedAddresses(false);
    calculateDeliveryFee(addr);
  }, [calculateDeliveryFee]);

  const handleEditSavedAddress = (addr: StructuredAddress) => {
    setEditingAddress(addr);
    setIsShowingSavedAddresses(false);
  };

  const handleDeleteSavedAddress = (addressId: string) => {
    const nextAddresses = savedAddresses.filter((address) => address.id !== addressId);
    persistAddresses(nextAddresses);

    if (structuredAddress?.id === addressId) {
      setStructuredAddress(null);
      localStorage.removeItem(SESSION_ADDRESS_KEY);
      setDeliveryFee(0);
      setDeliveryDistanceKm(null);
      setDeliveryEstimatedTime(null);
      setDeliveryError("");
    }
  };

  const handleSaveContact = () => {
    if (!name.trim()) {
      toast.info("Preencha seu nome e sobrenome para continuar.");
      return;
    }

    if (!isNameValid) {
      toast.info("Por favor, digite seu nome e sobrenome completo.");
      return;
    }

    if (phone.replace(/\D/g, "").length < 10) {
      toast.info("Preencha um telefone válido para continuar.");
      return;
    }

    localStorage.setItem(SESSION_NAME_KEY, name.trim());
    localStorage.setItem(SESSION_PHONE_KEY, phone);
    setIsEditingContact(false);
  };

  const handleSaveCoupon = async () => {
    const trimmedCoupon = couponCode.trim().toUpperCase();

    if (!trimmedCoupon) {
      toast.info("Digite um cupom para salvar.");
      return;
    }

    setIsValidatingCoupon(true);
    try {
      const { getApiHeaders, getApiBaseUrl } = await import("@/services/api");
      const response = await fetch(`${getApiBaseUrl()}/coupons/validate`, {
        method: "POST",
        headers: { ...getApiHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ title: trimmedCoupon, orderTotal: effectiveTotalPrice, nonPromoItemsTotal }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.message || "Cupom inválido ou expirado.");
      }

      const data = await response.json();
      setCouponData({ discountAmount: data.discountAmount, type: data.coupon.type, coupon: data.coupon });
      setSavedCouponCode(trimmedCoupon);
      setCouponCode(trimmedCoupon);
      setIsEditingCoupon(false);
      toast.success("Cupom aplicado com sucesso!");
    } catch (error: any) {
      toast.error(error.message || "Erro ao validar o cupom.");
    } finally {
      setIsValidatingCoupon(false);
    }
  };

  const handleRemoveCoupon = () => {
    setCouponCode("");
    setSavedCouponCode("");
    setCouponData(null);
    setIsEditingCoupon(false);
    toast.success("Cupom removido.");
  };

  const handleRemoveItem = (
    productId: string,
    selectedVariation?: string,
    orderBumpId?: string | null,
    customizationLineId?: string | null,
    observation?: string | null,
  ) => {
    removeFromCart(productId, selectedVariation, orderBumpId, customizationLineId, observation);
  };

  const handleClearCart = () => {
    clearCart();
  };

  const goToDelivery = () => {
    if (!effectiveItems.length) return;

    if (minOrderSettings && !minOrderSettings.achieved) {
      toast.info(`Faltam ${formatPrice(minOrderSettings.remaining)} para atingir o pedido mínimo de ${formatPrice(minOrderSettings.minVal)}.`);
      return;
    }

    const stockError = validateCartStockAllocation(effectiveItems);
    if (stockError) {
      toast.error(stockError);
      return;
    }

    setStep("delivery");
    trackEvent('InitiateCheckout', {
      value: effectiveTotalPrice,
      currency: 'BRL',
      num_items: totalItems
    });
  };

  const goToPayment = () => {
    if (minOrderSettings && !minOrderSettings.achieved) {
      toast.info(`Faltam ${formatPrice(minOrderSettings.remaining)} para atingir o pedido mínimo de ${formatPrice(minOrderSettings.minVal)}.`);
      return;
    }

    if (isEditingContact || !isContactValid) {
      // Leva o cliente direto para o preenchimento dos dados
      setIsContactModalOpen(true);
      return;
    }

    if (deliveryModality !== "STORE_PICKUP") {
      if (!isAddressValid) {
        setEditingAddress(null);
        setIsShowingSavedAddresses(savedAddresses.length > 0);
        setIsAddressModalOpen(true);
        return;
      }

      if (isCalculatingFee) {
        toast.info("Aguarde o cálculo da entrega para continuar.");
        return;
      }

      if (!hasValidDeliveryFee) {
        toast.info(deliveryError || "A entrega precisa ser calculada antes de continuar.");
        return;
      }
    }

    setPaymentMethod(null);
    setCreditMode("avista");
    setCreditInstallments(1);
    setNeedsChange("não");
    setChangeFor("");
    setTempChangeFor("");
    setStep("payment");
  };

  const goToConfirmation = () => {
    if (!hasSelectedPaymentMethod) {
      toast.info("Selecione uma forma de pagamento para continuar.");
      return;
    }

    if (paymentMethod === "Dinheiro" && needsChange === "sim" && !changeFor.trim()) {
      toast.info("Informe o valor do troco para continuar.");
      return;
    }

    if (paymentMethod === "Dinheiro" && needsChange === "sim" && !isChangeEnough) {
      toast.info("O troco precisa ser para um valor maior ou igual ao total com entrega.");
      return;
    }

    if (!isPaymentValid) {
      toast.info("Informe o troco para continuar.");
      return;
    }

    setStep("confirmation");
    trackEvent('AddPaymentInfo', {
      value: finalTotal,
      currency: 'BRL',
      payment_type: paymentMethod
    });
  };

  const checkoutItems = finalizedOrder?.items ?? effectiveItems;
  const checkoutName = finalizedOrder?.customerName ?? name;
  const checkoutPhone = finalizedOrder?.customerPhone ?? phone;
  const checkoutAddress = finalizedOrder?.customerAddress ?? savedAddressDisplay;
  const checkoutDeliveryModality = finalizedOrder?.deliveryModality ?? deliveryModality;
  const checkoutOrderNote = finalizedOrder?.orderNote ?? orderNote;
  const checkoutSubtotal = finalizedOrder?.subtotal ?? effectiveTotalPrice;
  const checkoutDeliveryFee = finalizedOrder?.deliveryFee ?? deliveryFee;
  const checkoutTotal = finalizedOrder?.total ?? finalTotal;
  const checkoutPixDiscount = finalizedOrder?.pixDiscount ?? pixDiscount;
  const checkoutSavedCouponCode = finalizedOrder?.savedCouponCode ?? savedCouponCode;
  const checkoutPaymentMethod = finalizedOrder?.paymentMethod ?? paymentMethod;
  const checkoutPaymentLabel = finalizedOrder?.paymentLabel ?? paymentLabel;
  const checkoutCreditMode = finalizedOrder?.creditMode ?? creditMode;
  const checkoutCreditInstallments = finalizedOrder?.creditInstallments ?? effectiveCreditInstallments;
  const checkoutCreditInterest = finalizedOrder?.creditInterest ?? selectedInstallment.interest;
  const checkoutNeedsChange = finalizedOrder?.needsChange ?? needsChange;
  const checkoutChangeFor = finalizedOrder?.changeFor ?? changeFor;
  const checkoutEstimatedTime = finalizedOrder?.estimatedTimeStr ?? deliveryEstimatedTime;
  const checkoutNote = finalizedOrder?.orderNote ?? orderNote;
  const checkoutRedeemedReward = finalizedOrder?.redeemedReward ?? redeemedReward;
  const checkoutLoyaltyDiscount = finalizedOrder?.loyaltyDiscount ?? (loyaltyDiscount || 0);
  const checkoutReferralCode = finalizedOrder?.referralCodeUsed ?? (appliedReferralCode || null);
  const checkoutReferralDiscount = finalizedOrder?.referralDiscount ?? referralDiscountAmount;
  const checkoutReferralCredit = finalizedOrder?.referralCreditUsed ?? referralCreditAmount;

  useEffect(() => {
    if (!isFinishModalOpen || !referralProgram?.isActive || !checkoutPhone) {
      return;
    }
    let active = true;
    storeReferralsService.getMyLink(checkoutPhone).then((res) => {
      if (!active) return;
      if (res?.eligible && res.code) {
        setFinishReferralLink(res);
      } else {
        setFinishReferralLink(null);
      }
    });
    return () => {
      active = false;
    };
  }, [isFinishModalOpen, referralProgram?.isActive, checkoutPhone]);

  const checkoutMessage = useMemo(() => {
    const itemsFormatted = checkoutItems.map(item => {
      const isCombo = item.product.isCombo;
      const isBump = !!((item as any).isOrderBump || (item.product as any).isOrderBump);
      const prefix = isCombo ? "[COMBO] " : isBump ? "[PEÇA TAMBÉM] " : "";
      const categoryStr = item.product.category ? ` [${item.product.category}]` : "";
      let qtyStr = `${item.quantity} x ${prefix}${item.product.name}${categoryStr}: ${formatPrice(item.product.price * item.quantity)}`;
      if (item.selectedVariation) {
        qtyStr += `\n    ${item.quantity}x ${item.selectedVariation}`;
      }
      if (isCombo && item.product.comboItems && item.product.comboItems.length > 0) {
        item.product.comboItems.forEach(ci => {
          const compQtd = (ci.quantity || 1) * item.quantity;
          const chosen = item.comboSelections?.find((cs) => cs.productId === ci.productId);
          const effectiveVar = ci.variation || chosen?.variation;
          const compVar = effectiveVar ? ` (${effectiveVar})` : "";
          qtyStr += `\n    • ${compQtd}x ${ci.productName}${compVar}`;
        });
      }
      if (item.observation?.trim()) {
        qtyStr += `\n    Obs: ${item.observation.trim()}`;
      }
      if (item.isCustomized && item.customizationSnapshot?.stages) {
        item.customizationSnapshot.stages.forEach((stage: any) => {
          const opts = (stage.options || []).map((opt: any) => {
            const optQtd = opt.quantity > 1 ? `${opt.quantity}x ` : "";
            const optPrice = Number(opt.totalPrice) > 0 ? ` (+${formatPrice(Number(opt.totalPrice))})` : "";
            return `${optQtd}${opt.name}${optPrice}`;
          }).join(", ");
          if (opts) {
            qtyStr += `\n    • [${stage.groupName}]: ${opts}`;
          }
        });
      }
      return qtyStr;
    }).join("\n\n");

    const isCredit = checkoutPaymentMethod === "Cartão de Crédito";
    const isDebit = checkoutPaymentMethod === "Cartão de Débito";
    const isPix = checkoutPaymentMethod === "PIX";
    const isCash = checkoutPaymentMethod === "Dinheiro";
    const isMealVoucher = checkoutPaymentMethod === "Vale refeição";
    const isFoodVoucher = checkoutPaymentMethod === "Vale alimentação";

    const paymentLabelFormat = isPix 
      ? `PIX`
      : isDebit
        ? `Cartão de Débito`
        : isCash
          ? `Dinheiro`
          : isMealVoucher
            ? `Vale refeição`
            : isFoodVoucher
              ? `Vale alimentação`
              : checkoutCreditMode === "parcelado"
                ? `Cartão de Crédito - ${checkoutCreditInstallments}x ${formatPrice(checkoutTotal / checkoutCreditInstallments)}`
                : `Cartão de Crédito - 1x ${formatPrice(checkoutTotal)}`;

    const pagamentoType = isPix
      ? (pixOnTerminal ? `Presencial (Pix na maquininha)` : `Online`)
      : isCash 
        ? `Presencial (Dinheiro)` 
        : (isMealVoucher || isFoodVoucher)
          ? `Presencial (Voucher na maquininha)`
          : `Presencial (Máquina de cartão)`;
        
    const finishOrderNumber = finalizedOrder ? finalizedOrder.orderNumber : Date.now().toString().slice(-4);
    const lines = [
      `Olá, meu nome é ${checkoutName || "-"}, esse é o meu pedido realizado através do site`,
      `--------`,
      ``,
      itemsFormatted,
      ``,
      `--------`,
      `Quantidade de itens: ${checkoutItems.reduce((acc, item) => acc + item.quantity, 0)} `,
      `Total dos itens: ${formatPrice(checkoutSubtotal)}`,
      `--------`,
      checkoutDeliveryModality === "STORE_PICKUP" ? `Entrega: Retirada na loja` : `Valor da entrega: ${isFreeShippingApplicable || checkoutDeliveryFee === 0 ? "Grátis" : (checkoutDeliveryFee === null ? "A combinar" : formatPrice(checkoutDeliveryFee))}`
    ];

    if (checkoutRedeemedReward) {
      lines.push(`FIDELIDADE: ${checkoutRedeemedReward.rewardTitle}`);
    }

    if (checkoutLoyaltyDiscount > 0) {
      lines.push(`Fidelidade: -${formatPrice(checkoutLoyaltyDiscount)}`);
    }

    if (checkoutReferralDiscount > 0) {
      lines.push(
        `Indicação${checkoutReferralCode ? ` (${checkoutReferralCode})` : ""}: -${formatPrice(checkoutReferralDiscount)}`,
      );
    }

    if (checkoutReferralCredit > 0) {
      lines.push(`Saldo Indique e Ganhe: -${formatPrice(checkoutReferralCredit)}`);
    }

    if (checkoutSavedCouponCode) {
       const cDiscount = couponData?.type === 'FREE_SHIPPING' ? 'Frete Grátis' : (couponData?.discountAmount ? formatPrice(couponData.discountAmount) : "");
       lines.push(`Cupom: ${checkoutSavedCouponCode} ${cDiscount}`);
    }

    if (isPix && checkoutPixDiscount > 0) {
      lines.push(`Desconto PIX: ${formatPrice(checkoutPixDiscount)}`);
    }

    const isVoucher = isMealVoucher || isFoodVoucher;
    const checkoutCardSurcharge = isCredit ? checkoutCreditInterest : (isDebit ? debitFeePercent : (isVoucher ? voucherFeePercent : 0));
    if ((isCredit || isDebit || isVoucher) && checkoutCardSurcharge > 0) {
      const baseForCredit = checkoutSubtotal - (couponData?.discountAmount || 0) + (checkoutDeliveryFee || 0);
      const interestAmt = checkoutTotal - baseForCredit;
      if (interestAmt > 0) {
        lines.push(`Acréscimo cartão: ${formatPrice(interestAmt)}`);
      }
    }

    lines.push(`Valor Total: ${formatPrice(checkoutTotal)}`);
    lines.push(`Forma de pagamento: ${paymentLabelFormat}`);
    
    if (isCash && checkoutNeedsChange === "sim") {
      const changeForVal = parseCurrencyInput(checkoutChangeFor);
      if (changeForVal > checkoutTotal) {
         lines.push(`Troco para: ${formatPrice(changeForVal)}`);
         lines.push(`Valor do troco: ${formatPrice(changeForVal - checkoutTotal)}`);
      }
    }

    if (isPix && !pixOnTerminal) {
      const rawPixKey = storeSettings?.pixKey || PIX_KEY;
      const cleanPixKey = unmaskPixKey(rawPixKey, storeSettings?.pixKeyType);
      const translatedType = translatePixKeyType(storeSettings?.pixKeyType);
      lines.push(`Chave PIX: ${cleanPixKey} (${translatedType})`);
      lines.push(`Titular da conta: ${storeSettings?.pixHolder || PIX_HOLDER}`);
    }

    lines.push(`Pagamento: ${pagamentoType}`);
    lines.push(...formatLoyaltyWhatsAppLines(finalizedOrder?.loyaltyStatus));
    
    if (checkoutDeliveryModality === "STORE_PICKUP") {
      const pickupAddress = [
        storeSettings?.street,
        storeSettings?.number,
        storeSettings?.complement,
        storeSettings?.neighborhood,
        storeSettings?.city,
      ].filter(Boolean).join(", ");
      lines.push(`Para entregar em: Retirada na loja${pickupAddress ? ` (${pickupAddress})` : ""}`);
    } else {
      lines.push(`Para entregar em: ${checkoutAddress || "-"}`);
    }
    
    if (checkoutNote && checkoutNote.trim() !== "") {
       lines.push(`Observação do Pedido: ${checkoutNote.trim()}`);
    }
    lines.push(`Contato: ${checkoutPhone || "-"}`);
    if (checkoutDeliveryModality !== "STORE_PICKUP" && checkoutEstimatedTime) {
      lines.push(`Estimativa de entrega: ${checkoutEstimatedTime}`);
    }
    lines.push(`Número do pedido: ${finishOrderNumber}`);
    if (finalizedOrder?.id) {
      lines.push(`Acompanhe seu pedido: ${window.location.origin}/pedido/${finalizedOrder.id}`);
    }
    
    lines.push(`--------`);
    lines.push(`Pedido feito na ${storeSettings?.storeName || ""}`);

    return encodeURIComponent(lines.join("\n"));
  }, [
    checkoutAddress,
    checkoutCreditInstallments,
    checkoutCreditInterest,
    checkoutCreditMode,
    checkoutDeliveryFee,
    checkoutItems,
    checkoutName,
    checkoutOrderNote,
    checkoutPaymentMethod,
    checkoutPhone,
    checkoutPixDiscount,
    checkoutSavedCouponCode,
    checkoutSubtotal,
    checkoutTotal,
    checkoutNeedsChange,
    checkoutChangeFor,
    checkoutRedeemedReward,
    couponData,
    finalizedOrder,
    pixOnTerminal,
    storeSettings
  ]);

  const finalizeOrder = async () => {
    if (minOrderSettings && !minOrderSettings.achieved) {
      toast.info(`O valor mínimo do pedido é ${formatPrice(minOrderSettings.minVal)}.`);
      return;
    }

    const isDeliveryValid = deliveryModality === "STORE_PICKUP" || (isAddressValid && hasValidDeliveryFee);
    if (!isContactValid || !isDeliveryValid || !isPaymentValid || effectiveItems.length === 0 || !paymentMethod) {
      toast.info("Preencha todas as etapas obrigatórias para finalizar.");
      return;
    }

    if (paymentMethod === "Dinheiro" && needsChange === "sim" && !isChangeEnough) {
      toast.info("O troco precisa ser para um valor maior ou igual ao total com entrega.");
      return;
    }

    setIsSubmitting(true);

    try {
      const orderItems = effectiveItems.map((item) => ({ ...item }));
      const payload = {
        customerName: name.trim(),
        customerPhone: phone.trim(),
        itemsTotal: Number(effectiveTotalPrice.toFixed(2)),
        freight: deliveryModality === "STORE_PICKUP" || isFreeShippingApplicable ? 0 : (deliveryFee === null ? -1 : Number(deliveryFee.toFixed(2))),
        paymentDiscount: paymentMethod === 'PIX' ? Number(pixDiscount.toFixed(2)) : 0,
        installmentSurcharge: (paymentMethod === 'Cartão de Crédito' || paymentMethod === 'Cartão de Débito' || paymentMethod === 'Vale refeição' || paymentMethod === 'Vale alimentação') ? Number(cardSurchargeAmount.toFixed(2)) : 0,
        couponTitle: savedCouponCode || undefined,
        couponDiscount: couponData?.type !== 'FREE_SHIPPING' ? Number(computedCouponDiscount.toFixed(2)) : 0,
        couponFreightDiscount: isFreeShippingByCoupon ? (deliveryFee === null ? 0 : Number(deliveryFee.toFixed(2))) : 0,
        receiptDiscount: loyaltyDiscount > 0 ? Number(loyaltyDiscount.toFixed(2)) : 0,
        referralCode: appliedReferralCode || undefined,
        useReferralCredit: useReferralCredit && referralCreditAmount > 0 ? true : undefined,
        referralCreditAmount:
          useReferralCredit && referralCreditAmount > 0
            ? Number(referralCreditAmount.toFixed(2))
            : undefined,
        totalOrder: Number(finalTotal.toFixed(2)),
        totalReceived: Number(finalTotal.toFixed(2)),
        paymentType: ((paymentMethod === 'PIX' && !pixOnTerminal) || paymentMethod === 'Cartão de Crédito Online') ? 'online' : 'entrega',
        paymentMethod: (paymentMethod === 'PIX') ? 'pix' : (paymentMethod === 'Cartão de Crédito' || paymentMethod === 'Cartão de Crédito Online') ? 'credit' : (paymentMethod === 'Cartão de Débito') ? 'debit' : (paymentMethod === 'Dinheiro') ? 'cash' : (paymentMethod === 'Vale refeição') ? 'meal_voucher' : (paymentMethod === 'Vale alimentação') ? 'food_voucher' : paymentMethod,
        installments: (paymentMethod === 'Cartão de Crédito' || paymentMethod === 'Cartão de Crédito Online') ? effectiveCreditInstallments : 1,
        deliveryModality: deliveryModality,
        street: deliveryModality === "STORE_PICKUP" ? (storeSettings?.street || "Retirada na loja") : (structuredAddress?.mainText || savedAddressDisplay),
        number: deliveryModality === "STORE_PICKUP" ? (storeSettings?.number || "S/N") : (structuredAddress?.number || "S/N"),
        neighborhood: deliveryModality === "STORE_PICKUP" ? (storeSettings?.neighborhood || "Centro") : (structuredAddress?.secondaryText?.split(',')[0] || "Local"),
        city: deliveryModality === "STORE_PICKUP" ? (storeSettings?.city || storeSettings?.searchCity || "Campo Grande") : (structuredAddress?.city || storeSettings?.searchCity || "Campo Grande"),
        state: deliveryModality === "STORE_PICKUP" ? (storeSettings?.state || "MS") : (structuredAddress?.state || "MS"),
        cep: deliveryModality === "STORE_PICKUP" ? (storeSettings?.cep || "00000-000") : (structuredAddress?.cep ? structuredAddress.cep : "00000-000"),
        complement: deliveryModality === "STORE_PICKUP" ? (storeSettings?.complement || "") : (structuredAddress?.complement || ""),
        observation: orderNote.trim() || undefined,
        amountProvided: paymentMethod === 'Dinheiro' ? (needsChange === 'sim' ? Number(parseCurrencyInput(changeFor).toFixed(2)) : Number(finalTotal.toFixed(2))) : undefined,
        changeAmount: paymentMethod === 'Dinheiro' && needsChange === 'sim' ? Number(Math.max(0, parseCurrencyInput(changeFor) - finalTotal).toFixed(2)) : undefined,
        items: orderItems.map(item => ({
          productId: item.product.id,
          productName: item.product.name,
          quantity: item.quantity,
          price: item.product.price,
          variation: item.selectedVariation,
          observation: item.observation?.trim() || undefined,
          comboId: item.product.isCombo ? item.product.comboId || item.product.id : undefined,
          isCombo: !!item.product.isCombo,
          comboSelections: item.comboSelections || undefined,
          isOrderBump: (item as any).isOrderBump || false,
          orderBumpId: (item as any).orderBumpId || undefined,
          isCustomized: !!item.isCustomized,
          customizationSnapshot: item.customizationSnapshot || undefined,
        })),
        redeemedReward: redeemedReward ? {
          rewardType: redeemedReward.rewardType,
          rewardTitle: redeemedReward.rewardTitle,
          discountValue: loyaltyDiscount > 0 ? loyaltyDiscount : undefined
        } : undefined
      };

      const result = await ordersService.createStoreOrder(payload as any);
      const orderId = result.id;
      const orderNumber = result.orderNumber;
      const createdAt = new Date().toISOString();
      if (deliveryEstimatedTime) {
        saveOrderDeliveryEstimate(orderId, deliveryEstimatedTime);
      }
      // Cartão online segue direto para a operadora. Nos demais, o pedido só entra em "Meus pedidos de hoje"
      // depois do clique em "Enviar via WhatsApp" (ou já aqui, se a loja não tem WhatsApp para receber).
      if (paymentMethod === "Cartão de Crédito Online" || !storeSettings?.phone?.replace(/\D/g, "")) {
        rememberOrder({ id: orderId, orderNumber, createdAt });
      }

      // Mercado Pago (Pix QR Code ou cartão): o pagamento acontece na página do pedido, que confirma sozinha.
      // O valor cobrado é o do pedido gravado no servidor.
      const paysWithMercadoPagoPix = paymentMethod === "PIX" && mpCheckout.pix;
      const paysWithMercadoPagoCard = paymentMethod === "Cartão de Crédito Online" && mpCheckout.card;
      if (paysWithMercadoPagoPix || paysWithMercadoPagoCard) {
        if (paysWithMercadoPagoPix) rememberOrder({ id: orderId, orderNumber, createdAt });
        clearPersistedLoyaltyRedemption();
        setRedeemedReward(null);
        setLoyaltyDiscount(0);
        clearCart();
        setIsCartOpen(false);
        navigate(`/pedido/${orderId}/pagamento?metodo=${paysWithMercadoPagoPix ? "pix" : "cartao"}`);
        return;
      }

      // Cartão online: o pedido já foi criado e aparece para a loja como pagamento pendente;
      // aqui só seguimos para o checkout da operadora.
      if (paymentMethod === "Cartão de Crédito Online") {
        try {
          const checkoutResponse = await ordersService.createOnlineCheckout(orderId, window.location.origin);
          if (checkoutResponse?.checkoutUrl) {
            setRedeemedReward(null);
            setLoyaltyDiscount(0);
            clearCart();
            setIsCartOpen(false);
            toast.info("Redirecionando para o pagamento seguro...");
            window.location.href = checkoutResponse.checkoutUrl;
            return;
          }
        } catch (checkoutErr: any) {
          // segue para a mensagem abaixo
        }
        // Sem link de pagamento: o carrinho continua e o pedido não pago é cancelado sozinho
        toast.error("Não foi possível iniciar o pagamento com cartão. Tente novamente ou escolha outra forma de pagamento.");
        return;
      }

      addOrder({
        id: orderId,
        createdAt,
        customerName: name.trim(),
        customerPhone: phone.trim(),
        customerAddress: deliveryModality === "STORE_PICKUP" ? "Retirada na loja" : savedAddressDisplay,
        paymentMethod,
        deliveryFee: deliveryModality === "STORE_PICKUP" || isFreeShippingApplicable ? 0 : deliveryFee,
        subtotal: effectiveTotalPrice,
        total: finalTotal,
        items: orderItems,
      });
      setFinalizedOrder({
        id: orderId,
        orderNumber,
        createdAt,
        customerName: name.trim(),
        customerPhone: phone.trim(),
        customerAddress: deliveryModality === "STORE_PICKUP" ? "Retirada na loja" : savedAddressDisplay,
        orderNote,
        paymentMethod,
        paymentLabel,
        deliveryModality,
        deliveryFee: deliveryModality === "STORE_PICKUP" || isFreeShippingApplicable ? 0 : deliveryFee,
        subtotal: effectiveTotalPrice,
        total: finalTotal,
        pixDiscount,
        loyaltyDiscount,
        referralCodeUsed: appliedReferralCode || null,
        referralDiscount: referralDiscountAmount,
        referralCreditUsed: referralCreditAmount,
        creditMode,
        creditInstallments: effectiveCreditInstallments,
        creditInterest: selectedInstallment.interest,
        savedCouponCode,
        needsChange,
        changeFor,
        estimatedTimeStr: deliveryModality === "STORE_PICKUP" ? null : deliveryEstimatedTime,
        redeemedReward,
        loyaltyStatus: result.loyaltyStatus ?? null,
        items: orderItems,
      });

      clearPersistedLoyaltyRedemption();
      setRedeemedReward(null);
      setLoyaltyDiscount(0);
      if (appliedReferralCode) clearReferralCode();
      setAppliedReferralCode("");
      setReferralCodeInput("");
      setUseReferralCredit(false);
      clearCart();
      setHasCopiedPix(paymentMethod !== "PIX" || pixOnTerminal);
      setIsCartOpen(false);

      setIsFinishModalOpen(true);

      // Verificação de Recompra (histórico local e janela de 7 dias)
      const LAST_PURCHASE_KEY = "podemais-last-purchase-timestamp";
      const ORDER_COUNT_KEY = "podemais-customer-order-count";
      const AD_CLICK_KEY = "podemais-ad-click-data";
      
      const lastPurchaseTimeStr = localStorage.getItem(LAST_PURCHASE_KEY);
      const prevOrderCountStr = localStorage.getItem(ORDER_COUNT_KEY);
      const adClickDataStr = localStorage.getItem(AD_CLICK_KEY);
      
      const now = Date.now();
      const prevOrderCount = prevOrderCountStr ? parseInt(prevOrderCountStr, 10) : 0;
      const newOrderCount = prevOrderCount + 1;
      
      let isRecompra7Dias = false;
      let daysSinceLastPurchase: number | undefined = undefined;

      if (lastPurchaseTimeStr) {
        const lastTime = parseInt(lastPurchaseTimeStr, 10);
        if (!isNaN(lastTime)) {
          const diffMs = now - lastTime;
          daysSinceLastPurchase = Math.floor(diffMs / (1000 * 60 * 60 * 24));
          if (daysSinceLastPurchase <= 7) {
            isRecompra7Dias = true;
          }
        }
      }

      let adData: any = null;
      if (adClickDataStr) {
        try {
          const parsed = JSON.parse(adClickDataStr);
          if (parsed && (now - parsed.timestamp) <= 7 * 24 * 60 * 60 * 1000) {
            adData = parsed;
          }
        } catch (e) {}
      }

      // Atualiza o histórico para a próxima compra
      localStorage.setItem(LAST_PURCHASE_KEY, String(now));
      localStorage.setItem(ORDER_COUNT_KEY, String(newOrderCount));

      const orderData: Record<string, any> = {
        value: finalTotal,
        currency: 'BRL',
        num_items: totalItems,
        is_returning_customer: prevOrderCount > 0,
        recompra_7_dias: isRecompra7Dias,
        customer_order_count: newOrderCount,
      };
      if (daysSinceLastPurchase !== undefined) {
        orderData.days_since_last_purchase = daysSinceLastPurchase;
      }
      if (adData) {
        if (adData.fbclid) orderData.fbclid = adData.fbclid;
        if (adData.utmCampaign) orderData.utm_campaign = adData.utmCampaign;
        orderData.origem_anuncio_7dias = true;
      }

      const eventId = orderId ? String(orderId) : `order_${orderNumber}`;
      trackEvent('Purchase', orderData, { eventID: eventId });

      if (isRecompra7Dias) {
        trackCustomEvent('Recompra7Dias', {
          valor: finalTotal,
          dias_desde_ultima_compra: daysSinceLastPurchase,
          qtd_pedidos: newOrderCount,
          veio_de_anuncio: !!adData,
        });
      }
      
      trackCustomEvent('PedidoVendizap', {
        entrega: "Entrega",
        taxa_entrega: deliveryFee,
        desconto_pix: paymentMethod === 'PIX' ? pixDiscount : 0,
        formaPagamento: paymentMethod === 'PIX' ? 'PIX' : paymentMethod === 'Cartão de Crédito' ? 'Credit' : paymentMethod === 'Cartão de Débito' ? 'Debit' : 'Cash',
          itens: JSON.stringify(orderItems.map(item => ({
            id: item.product.id,
            nome: item.product.name,
            categoria: {
              id: item.product.categoryId || "",
              nome: item.product.category
            },
            quantidade: item.quantity,
            preco: item.product.price
          }))),
          qtdItens: totalItems,
          valor: finalTotal,
          recompra_7_dias: isRecompra7Dias,
          origem_anuncio: !!adData
        });
    } catch (error: any) {
      const errorMsg = error?.response?.data?.message || error?.message || "Erro ao criar pedido.";
      const msgStr = Array.isArray(errorMsg) ? errorMsg.join(" ") : String(errorMsg);
      if (msgStr.toLowerCase().includes("bloqueado") || msgStr.toLowerCase().includes("block list")) {
        setBlockedPhoneError("Não foi possível finalizar o pedido. Este número de telefone está bloqueado para compras.");
      }
      toast.error(msgStr);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCopyPix = async () => {
    const rawPixKey = storeSettings?.pixKey || PIX_KEY;
    const pixPayload = generatePixPayload({
      key: rawPixKey,
      keyType: storeSettings?.pixKeyType,
      name: storeSettings?.storeName || storeSettings?.name || "PODI PEDIR",
      city: storeSettings?.city || "SAO PAULO",
      amount: checkoutTotal > 0 ? checkoutTotal : finalTotal,
    });
    const textToCopy = pixPayload || rawPixKey;

    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(textToCopy);
      } else {
        const textArea = document.createElement("textarea");
        textArea.value = textToCopy;
        textArea.style.position = "fixed";
        textArea.style.left = "-999999px";
        textArea.style.top = "-999999px";
        document.body.appendChild(textArea);
        textArea.focus();
        textArea.select();
        const successful = document.execCommand('copy');
        document.body.removeChild(textArea);
        if (!successful) throw new Error('Falha ao copiar');
      }
      setHasCopiedPix(true);
      toast.success(pixPayload ? "PIX Copia e Cola (com valor) copiado!" : "Chave PIX copiada!");
    } catch {
      toast.error("Não foi possível copiar o código PIX.");
    }
  };

  const handleSendWhatsApp = () => {
    const numero = formatWhatsAppNumber(storeSettings?.phone);
    if (!numero) return;
    const urlApp = `whatsapp://send?phone=${numero}&text=${checkoutMessage}`;
    const urlWeb = `https://wa.me/${numero}?text=${checkoutMessage}`;
    const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
    setIsFinishModalOpen(false);
    setIsCartOpen(false);
    if (finalizedOrder?.id) {
      rememberOrder({
        id: finalizedOrder.id,
        orderNumber: finalizedOrder.orderNumber,
        createdAt: finalizedOrder.createdAt,
      });
      navigate(`/pedido/${finalizedOrder.id}`);
    }
    if (isMobile) {
      window.location.href = urlApp;
      setTimeout(() => {
        if (document.visibilityState === "visible") {
          window.open(urlWeb, "_blank", "noopener,noreferrer");
        }
      }, 1500);
    } else {
      window.open(urlWeb, "_blank", "noopener,noreferrer");
    }
  };

  const finishOrderNumber = finalizedOrder ? finalizedOrder.orderNumber : Date.now().toString().slice(-4);
  const finishDate = finalizedOrder ? new Date(finalizedOrder.createdAt) : new Date();

  return (
    <>
      {isCartOpen && (
        <div className="fixed inset-0 z-[90] flex justify-end">
          <div className="absolute inset-0 bg-foreground/40" onClick={closeCart} />
          <div className="relative flex h-full w-full max-w-md flex-col bg-[#f7f7f7] shadow-2xl md:h-full">
            <div className="flex items-center justify-between bg-primary px-5 py-4 text-primary-foreground">
              <div className="flex items-center gap-2">
                {step !== "cart" && (
                  <button
                    onClick={() => {
                      const stepOrder: CheckoutStep[] = ["cart", "delivery", "payment", "confirmation"];
                      const idx = stepOrder.indexOf(step);
                      if (idx > 0) setStep(stepOrder[idx - 1]);
                    }}
                    className="rounded-full p-1 text-primary-foreground/90 impact:flex impact:h-9 impact:w-9 impact:items-center impact:justify-center impact:rounded-md impact:bg-white/15 impact:text-primary-foreground"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                )}
                <div>
                  <p className="text-xs font-medium text-primary-foreground/80 impact:text-[11px] impact:font-bold impact:uppercase impact:tracking-[0.14em]">Entrega rápida</p>
                  <h2 className="text-lg font-bold impact:font-impact impact:text-2xl impact:font-normal impact:uppercase impact:leading-[1.15] impact:tracking-wide">{step === "cart" ? "Sua Sacola" : "Finalizar pedido"}</h2>
                </div>
              </div>
              <button onClick={closeCart} className="rounded-full p-1 text-primary-foreground/90 impact:flex impact:h-9 impact:w-9 impact:items-center impact:justify-center impact:rounded-md impact:bg-white/15 impact:text-primary-foreground">
                <X className="h-5 w-5" />
              </button>
            </div>

            {step !== "cart" && effectiveItems.length > 0 && (
              <div className="border-b border-border bg-card">
                <StepIndicator currentStep={step} />
              </div>
            )}

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
              {step === "cart" && (
                <div className="space-y-4 p-4">
                  {/* Barra de Progresso de Pedido Mínimo (estilo iFood) */}
                  {minOrderSettings && !minOrderSettings.achieved && items.length > 0 && (
                    <div className="rounded-2xl p-3.5 border bg-amber-50/90 border-amber-200 text-amber-900 transition-all">
                      <div className="flex items-center justify-between gap-2 mb-2 text-xs sm:text-sm">
                        <div className="flex items-center gap-2 font-medium">
                          <AlertCircle className="h-4 w-4 shrink-0 text-amber-600" />
                          <span>
                            Faltam <strong className="font-bold text-amber-800">{formatPrice(minOrderSettings.remaining)}</strong> para atingir o pedido mínimo de <strong className="font-bold">{formatPrice(minOrderSettings.minVal)}</strong>
                          </span>
                        </div>
                        <span className="text-xs font-bold shrink-0 opacity-80">
                          {minOrderSettings.progress}%
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-amber-200/60 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-amber-500 transition-all duration-500 ease-out"
                          style={{ width: `${minOrderSettings.progress}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {/* Barra de Progresso de Frete Grátis */}
                  {freeShippingSettings && items.length > 0 && (
                    <div className={`rounded-2xl p-3.5 border transition-all ${
                      freeShippingSettings.achieved
                        ? "bg-emerald-50/80 border-emerald-200/70 text-emerald-800"
                        : "bg-primary/5 border-primary/20 text-foreground"
                    }`}>
                      <div className="flex items-center justify-between gap-2 mb-2 text-xs sm:text-sm">
                        <div className="flex items-center gap-2 font-medium">
                          <Truck className={`h-4 w-4 shrink-0 ${freeShippingSettings.achieved ? "text-emerald-600" : "text-primary"}`} />
                          <span>
                            {freeShippingSettings.achieved ? (
                              <span className="font-bold text-emerald-700">Parabéns! Você ganhou Frete Grátis! 🎉</span>
                            ) : (
                              <>
                                Faltam apenas <strong className="font-bold text-primary">{formatPrice(freeShippingSettings.remaining)}</strong> para <strong className="font-bold">Frete Grátis</strong>
                              </>
                            )}
                          </span>
                        </div>
                        <span className="text-xs font-bold shrink-0 opacity-80">
                          {freeShippingSettings.achieved ? "100%" : `${freeShippingSettings.progress}%`}
                        </span>
                      </div>

                      <div className="h-2 w-full rounded-full bg-muted/60 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ease-out ${
                            freeShippingSettings.achieved ? "bg-emerald-500" : "bg-primary"
                          }`}
                          style={{ width: `${freeShippingSettings.progress}%` }}
                        />
                      </div>
                    </div>
                  )}
                  <div className="rounded-3xl bg-card p-4 shadow-sm">
                    <div className="mb-4 flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                          <Store className="h-5 w-5" />
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-foreground">Seu pedido</p>
                          <p className="text-xs text-muted-foreground">Revise os itens antes de continuar</p>
                        </div>
                      </div>
                      {items.length > 0 && (
                        <button
                          type="button"
                          onClick={handleClearCart}
                          className="text-sm font-medium text-destructive transition-colors hover:text-destructive/80"
                        >
                          Limpar
                        </button>
                      )}
                    </div>

                    {items.length === 0 ? (
                      <div className="flex flex-col items-center justify-center gap-3 py-12 text-muted-foreground">
                        <ShoppingBag className="h-12 w-12" />
                        <p className="text-sm font-medium">Sua sacola está vazia</p>
                        <p className="text-center text-sm">Adicione produtos para iniciar o checkout.</p>
                      </div>
                    ) : (
                      <>
                        <div className="space-y-3">
                        {items.map((item, itemIdx) => {
                          const isAtLimit = (() => {
                            if (item.product.isCombo) {
                              const comboComponents = item.product.comboItems || [];
                              return comboComponents.some((ci) => {
                                const chosen = item.comboSelections?.find((cs) => cs.productId === ci.productId);
                                const compVar = ci.variation || chosen?.variation;
                                const reservedOther = getReservedStockInCart(items, ci.productId, compVar, itemIdx);
                                const compStock = ci.componentProduct
                                  ? getProductAvailableStock(ci.componentProduct, compVar)
                                  : null;
                                if (compStock === null) return false;
                                return (item.quantity + 1) * (ci.quantity || 1) + reservedOther > compStock;
                              });
                            }

                            const reservedOther = getReservedStockInCart(
                              items,
                              item.product.id,
                              item.selectedVariation,
                              itemIdx
                            );
                            const availableStock = getProductAvailableStock(
                              item.product,
                              item.selectedVariation
                            );

                            if (availableStock === null) return false;
                            return (item.quantity + 1) + reservedOther > availableStock;
                          })();

                          return (
                            <div
                              key={`${item.product.id}-${item.selectedVariation ?? "default"}`}
                            className="rounded-2xl border border-border bg-background p-3"
                          >
                            <div className="flex gap-3">
                              <CartItemImage
                                productId={item.product.id}
                                productImage={item.product.image}
                                productName={item.product.name}
                                className="h-16 w-16 rounded-xl bg-secondary/30"
                              />
                              <div className="flex flex-1 flex-col justify-between gap-2">
                                <div className="flex items-start justify-between gap-2">
                                  <div>
                                    {item.product.isCombo ? (
                                      <span className="mb-1 inline-block text-[10px] font-bold uppercase tracking-wider text-indigo-600 bg-indigo-50 px-1.5 py-0.5 rounded">
                                        Combo Especial
                                      </span>
                                    ) : item.product.category ? (
                                      <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-primary">
                                        {item.product.category}
                                      </span>
                                    ) : null}
                                    <p className="line-clamp-2 text-sm font-semibold text-foreground">{item.product.name}</p>
                                    {item.selectedVariation && (
                                      <p className="mt-1 text-xs text-muted-foreground">
                                        {item.selectedVariation}
                                      </p>
                                    )}

                                    {/* Componentes inclusos no combo */}
                                    {item.product.isCombo && item.product.comboItems && (
                                      <div className="mt-1.5 pl-2 border-l-2 border-indigo-200 space-y-0.5">
                                        {item.product.comboItems.map((ci, cIdx) => {
                                          const chosen = item.comboSelections?.find((cs) => cs.productId === ci.productId);
                                          const effectiveVariation = ci.variation || chosen?.variation;
                                          return (
                                            <p key={cIdx} className="text-[11px] text-muted-foreground">
                                              • {ci.quantity}x {ci.productName}
                                              {effectiveVariation ? (
                                                <span className="font-medium text-foreground"> ({effectiveVariation})</span>
                                              ) : ""}
                                            </p>
                                          );
                                        })}
                                      </div>
                                    )}

                                    {/* Personalização / Montagem por etapas */}
                                    {item.isCustomized && item.customizationSnapshot?.stages && (
                                      <div className="mt-1.5 pl-2 border-l-2 border-emerald-400 space-y-0.5">
                                        {item.customizationSnapshot.stages.map((stage: any, sIdx: number) => (
                                          <p key={sIdx} className="text-[11px] text-muted-foreground">
                                            <span className="font-semibold text-foreground">{stage.groupName}:</span>{" "}
                                            {(stage.options || []).map((o: any) => `${o.quantity > 1 ? `${o.quantity}x ` : ""}${o.name}${Number(o.totalPrice) > 0 ? ` (+${formatPrice(Number(o.totalPrice))})` : ""}`).join(", ")}
                                          </p>
                                        ))}
                                      </div>
                                    )}
                                    {item.observation && (
                                      <p className="mt-1.5 rounded-lg border border-amber-200/80 bg-amber-50/90 px-2 py-1 text-[11px] text-amber-900 break-words">
                                        <span className="font-semibold text-amber-800">Obs:</span> {item.observation}
                                      </p>
                                    )}
                                  </div>
                                  <button
                                    onClick={() => handleRemoveItem(item.product.id, item.selectedVariation, item.orderBumpId, item.customizationLineId, item.observation)}
                                    className="shrink-0 rounded-full p-1 text-muted-foreground hover:bg-secondary"
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </button>
                                </div>
                                <div className="flex items-center justify-between">
                                  <div className="flex items-center gap-1 rounded-full border border-border bg-card px-1 py-1 impact:rounded-[3px] impact:border-0 impact:bg-foreground impact:p-1 impact:tabular-nums">
                                    <button
                                      onClick={() => updateQuantity(item.product.id, item.quantity - 1, item.selectedVariation, item.orderBumpId, item.customizationLineId, item.observation)}
                                      className="rounded-full p-1.5 text-muted-foreground hover:bg-secondary impact:rounded-[2px] impact:bg-background/15 impact:text-background impact:hover:bg-background/15"
                                    >
                                      <Minus className="h-3 w-3" />
                                    </button>
                                    <span className="min-w-[28px] text-center text-sm font-semibold text-foreground impact:font-impact impact:text-base impact:font-normal impact:leading-none impact:text-background">
                                      {item.quantity}
                                    </span>
                                    <button
                                      disabled={isAtLimit}
                                      onClick={() => {
                                        if (isAtLimit) return;
                                        updateQuantity(item.product.id, item.quantity + 1, item.selectedVariation, item.orderBumpId, item.customizationLineId, item.observation);
                                      }}
                                      className={`rounded-full p-1.5 impact:rounded-[2px] ${isAtLimit ? "bg-muted text-muted-foreground cursor-not-allowed opacity-50" : "bg-primary text-primary-foreground"}`}
                                    >
                                      <Plus className="h-3 w-3" />
                                    </button>
                                  </div>
                                  <div className="text-right flex flex-col items-end">
                                    {item.product.isPromo && item.product.oldPrice && (
                                      <span className="text-xs text-muted-foreground line-through">
                                        {formatPrice(item.product.oldPrice * item.quantity)}
                                      </span>
                                    )}
                                    <span className="font-medium text-foreground whitespace-nowrap">
                                      {formatPrice(item.product.price * item.quantity)}
                                    </span>
                                  </div>
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    <OrderBumpSection
                      businessType={storeSettings?.businessType}
                      onOpenProductDetails={openBumpProductDetails}
                      onOpenVariationModal={(prod) => {
                        setBumpSelectedVariation(null);
                        setBumpProductModal(prod);
                      }}
                    />
                  </>
                )}
                  </div>
                </div>
              )}
              {step === "delivery" && (
                <div className="space-y-4 p-4">
                  {/* Cartão Fidelidade do Cliente */}
                  <LoyaltyCardWidget
                    customerPhone={phone}
                    orderAmount={effectiveTotalPrice}
                    selectedReward={redeemedReward}
                    onApplyRewardCoupon={(coupon) => {
                      setCouponCode(coupon);
                      setSavedCouponCode(coupon);
                    }}
                    onApplyDiscountValue={(discount) => {
                      setLoyaltyDiscount(discount);
                    }}
                    onRewardRedeemed={(reward) => {
                      if (!reward) {
                        clearPersistedLoyaltyRedemption();
                        setLoyaltyDiscount(0);
                      }
                      setRedeemedReward(reward);
                    }}
                  />

                  <div className="rounded-3xl bg-card p-4 shadow-sm">
                    <div className="mb-4 flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                        <User className="h-5 w-5" />
                      </div>
                      <div>
                        <h3 className="text-sm font-semibold text-foreground impact:text-xs impact:font-extrabold impact:uppercase impact:tracking-[0.14em]">Seus dados</h3>
                        <p className="text-xs text-muted-foreground">Quem vai receber o pedido?</p>
                      </div>
                    </div>

                    <div
                      className={`rounded-2xl border border-border bg-background p-4 ${!isContactValid ? "cursor-pointer" : ""}`}
                      onClick={!isContactValid ? () => setIsContactModalOpen(true) : undefined}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-2">
                          {name || phone ? (
                            <>
                              <div className="flex items-center gap-2 text-sm text-foreground">
                                <User className="h-4 w-4 text-primary" />
                                {name || "Nome não informado"}
                              </div>
                              <div className="flex items-center gap-2 text-sm text-foreground">
                                <Phone className="h-4 w-4 text-primary" />
                                {phone || "Telefone não informado"}
                              </div>
                            </>
                          ) : (
                            <div className="flex items-center gap-2 text-sm text-muted-foreground">
                              Adicione quem vai receber o pedido
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setIsContactModalOpen(true);
                          }}
                          className={
                            name || phone
                              ? "inline-flex items-center gap-1 text-sm font-medium text-primary"
                              : "inline-flex shrink-0 items-center rounded-full bg-primary px-4 py-1.5 text-sm font-semibold text-primary-foreground impact:rounded-[3px] impact:px-3 impact:text-xs impact:font-extrabold impact:uppercase impact:tracking-wide"
                          }
                        >
                          {name || phone ? (
                            <>
                              <Pencil className="h-4 w-4" />
                              Editar
                            </>
                          ) : (
                            "Adicionar"
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                  {storeSettings?.storePickupEnabled && (
                    <div className="rounded-3xl bg-card p-4 shadow-sm flex flex-col gap-3">
                      <h3 className="text-sm font-semibold text-foreground text-center impact:text-xs impact:font-extrabold impact:uppercase impact:tracking-[0.14em]">Como deseja receber o seu pedido?</h3>
                      <div className="flex w-full gap-2 p-1 bg-muted/30 rounded-xl">
                        <button
                          type="button"
                          className={`flex-1 py-3 px-2 rounded-lg text-sm font-medium transition-all ${
                            deliveryModality === "DELIVERY"
                              ? "bg-primary text-primary-foreground shadow"
                              : "text-muted-foreground hover:bg-muted/50"
                          }`}
                          onClick={() => setDeliveryModality("DELIVERY")}
                        >
                          Entrega
                        </button>
                        <button
                          type="button"
                          className={`flex-1 py-3 px-2 rounded-lg text-sm font-medium transition-all ${
                            deliveryModality === "STORE_PICKUP"
                              ? "bg-primary text-primary-foreground shadow"
                              : "text-muted-foreground hover:bg-muted/50"
                          }`}
                          onClick={() => setDeliveryModality("STORE_PICKUP")}
                        >
                          Retirar na loja
                        </button>
                      </div>
                    </div>
                  )}

                  {deliveryModality === "STORE_PICKUP" && storeSettings && (
                    <div className="rounded-3xl bg-card p-4 shadow-sm space-y-3">
                      <div className="flex items-center gap-3 mb-2">
                        <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                          <MapPin className="h-5 w-5" />
                        </div>
                        <div>
                          <h3 className="text-sm font-semibold text-foreground impact:text-xs impact:font-extrabold impact:uppercase impact:tracking-[0.14em]">Retirar na loja</h3>
                          <p className="text-xs text-muted-foreground">Venha buscar no nosso endereço</p>
                        </div>
                      </div>
                      <div className="rounded-2xl border border-border bg-background p-4 flex flex-col gap-3">
                        <p className="text-sm text-foreground leading-relaxed">
                          {storeSettings.street}, {storeSettings.number}
                          {storeSettings.complement ? ` - ${storeSettings.complement}` : ""}
                          <br />
                          {storeSettings.neighborhood} - {storeSettings.city} / {storeSettings.state}
                          <br />
                          CEP: {storeSettings.cep}
                        </p>
                        <a
                          href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${storeSettings.street}, ${storeSettings.number} - ${storeSettings.neighborhood}, ${storeSettings.city} - ${storeSettings.state}`)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center justify-center gap-2 w-full rounded-xl bg-primary/10 text-primary py-2.5 text-sm font-semibold hover:bg-primary/20 transition-colors"
                        >
                          <MapPin className="h-4 w-4" />
                          Abrir no Google Maps
                        </a>
                      </div>
                    </div>
                  )}
                  {deliveryModality === "DELIVERY" && (
                    <>
                      {freeShippingSettings && (
                    <div className={`rounded-2xl p-3 border transition-all ${
                      freeShippingSettings.achieved
                        ? "bg-emerald-50/80 border-emerald-200/70 text-emerald-800"
                        : "bg-primary/5 border-primary/20 text-foreground"
                    }`}>
                      <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
                        <div className="flex items-center gap-2 font-medium">
                          <Truck className={`h-4 w-4 shrink-0 ${freeShippingSettings.achieved ? "text-emerald-600" : "text-primary"}`} />
                          <span>
                            {freeShippingSettings.achieved ? (
                              <span className="font-bold text-emerald-700">Você atingiu o Frete Grátis! 🎉</span>
                            ) : (
                              <>
                                Faltam <strong className="font-bold text-primary">{formatPrice(freeShippingSettings.remaining)}</strong> para <strong className="font-bold">Frete Grátis</strong>
                              </>
                            )}
                          </span>
                        </div>
                        <span className="text-xs font-bold shrink-0 opacity-80">
                          {freeShippingSettings.achieved ? "100%" : `${freeShippingSettings.progress}%`}
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-muted/60 overflow-hidden mt-2">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ease-out ${
                            freeShippingSettings.achieved ? "bg-emerald-500" : "bg-primary"
                          }`}
                          style={{ width: `${freeShippingSettings.progress}%` }}
                        />
                      </div>
                    </div>
                      )}
                    <div className="rounded-3xl bg-card p-4 shadow-sm">
                    {structuredAddress ? (
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex gap-3">
                          <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-foreground" />
                          <div>
                            <p className="text-sm font-semibold text-foreground">
                              {structuredAddress.mainText}
                              {structuredAddress.number && structuredAddress.number !== "s/n" ? `, ${structuredAddress.number}` : ""}
                            </p>
                            <p className="text-xs text-muted-foreground">{structuredAddress.secondaryText}</p>
                            {structuredAddress.complement && (
                              <p className="mt-1 text-xs text-muted-foreground">
                                Complemento: {structuredAddress.complement}
                              </p>
                            )}
                            {structuredAddress.reference && (
                              <p className="text-xs text-muted-foreground">
                                Referência: {structuredAddress.reference}
                              </p>
                            )}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingAddress(null);
                            setIsShowingSavedAddresses(savedAddresses.length > 0);
                            setIsAddressModalOpen(true);
                          }}
                          className="text-sm font-medium text-primary"
                        >
                          Trocar
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingAddress(null);
                          setIsShowingSavedAddresses(false);
                          setIsAddressModalOpen(true);
                        }}
                        className="flex w-full items-center justify-between gap-3 rounded-2xl border border-border bg-background px-4 py-4 text-left"
                      >
                        <div>
                          <p className="text-sm font-semibold text-foreground">Cadastrar endereço</p>
                          <p className="text-xs text-muted-foreground">Informe onde deseja receber seu pedido</p>
                        </div>
                        <span className="inline-flex shrink-0 items-center rounded-full bg-primary px-4 py-1.5 text-sm font-semibold text-primary-foreground impact:rounded-[3px] impact:px-3 impact:text-xs impact:font-extrabold impact:uppercase impact:tracking-wide">
                          Adicionar
                        </span>
                      </button>
                    )}
                  </div>
                    </>
                  )}

                  <div className="rounded-3xl bg-card p-4 shadow-sm">
                    <div className="mb-4 flex items-center justify-between rounded-2xl border border-border bg-background p-4">
                      <div>
                        <h3 className="text-sm font-semibold text-foreground impact:text-xs impact:font-extrabold impact:uppercase impact:tracking-[0.14em]">Observação do pedido</h3>
                        <p className="text-xs text-muted-foreground line-clamp-1">{orderNote || "Ex: tocar interfone, sem cebola..."}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setIsNoteModalOpen(true)}
                        className="text-sm font-semibold text-primary"
                      >
                        {orderNote ? "Editar" : "Adicionar"}
                      </button>
                    </div>

                    {deliveryModality === "DELIVERY" ? (
                      isCalculatingFee ? (
                        <div className="flex items-center gap-2 text-sm text-foreground">
                          <Loader2 className="h-4 w-4 animate-spin text-primary" />
                          <span>Calculando total com entrega...</span>
                        </div>
                      ) : deliveryError ? (
                        <p className="text-sm font-semibold text-destructive">{deliveryError}</p>
                      ) : (
                        <>
                          {renderDeliveryStepBreakdown()}
                          <div className="mt-2 flex items-center justify-between border-t border-border pt-2 text-base">
                            <span className="font-medium text-muted-foreground">
                              {!isAddressValid
                                ? "Total sem entrega"
                                : deliveryFee === null
                                  ? "Total (taxa a combinar)"
                                  : "Total com entrega"}
                            </span>
                            <span className="text-lg font-bold text-primary impact:font-impact impact:text-2xl impact:font-normal impact:leading-none impact:tracking-wide impact:text-foreground">
                              {formatPrice(totalAfterCoupon + (isAddressValid ? effectiveDeliveryFee : 0))}
                            </span>
                          </div>
                          {!isAddressValid && (
                            <p className="mt-1 text-xs text-muted-foreground" data-testid="delivery-fee-pending">
                              A taxa de entrega aparece depois de informar o endereço.
                            </p>
                          )}
                          {isAddressValid && deliveryEstimatedTime && (
                            <div className="mt-3 flex items-center justify-center gap-2 rounded-xl bg-primary/10 px-3 py-2 text-primary">
                              <Clock className="h-4 w-4" />
                              <span className="text-sm font-medium">Estimativa de entrega: {deliveryEstimatedTime}</span>
                            </div>
                          )}
                        </>
                      )
                    ) : (
                      <>
                        {renderDeliveryStepBreakdown()}
                        <div className="mt-2 flex items-center justify-between border-t border-border pt-2 text-base">
                          <span className="font-medium text-muted-foreground">Total a pagar</span>
                          <span className="text-lg font-bold text-primary impact:font-impact impact:text-2xl impact:font-normal impact:leading-none impact:tracking-wide impact:text-foreground">{formatPrice(totalAfterCoupon)}</span>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              )}
              {step === "payment" && (
                <div className="space-y-4 p-4">
                  <div className="rounded-3xl bg-card p-4 shadow-sm">
                    <div className="mb-4 flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                        <Wallet className="h-5 w-5" />
                      </div>
                      <div>
                        <h3 className="text-sm font-semibold text-foreground impact:text-xs impact:font-extrabold impact:uppercase impact:tracking-[0.14em]">Pagamento</h3>
                        <p className="text-xs text-muted-foreground">Escolha como deseja pagar</p>
                      </div>
                    </div>

                    {hasPromoItems && (
                      <div className="mb-4 flex items-start gap-2 rounded-xl bg-amber-500/10 p-3 text-sm text-amber-600 dark:text-amber-500">
                        <Info className="mt-0.5 h-4 w-4 shrink-0" />
                        <p>
                          Desconto promocional válido <strong>{promoMethodsText}</strong>.
                        </p>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => setIsCouponModalOpen(true)}
                      className="mb-4 flex w-full items-center justify-between rounded-2xl border border-border bg-background px-4 py-3 text-left transition-colors hover:bg-secondary/60"
                    >
                      <div className="flex items-center gap-3">
                        <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${savedCouponCode ? "bg-primary/10 text-primary" : "bg-secondary text-muted-foreground"}`}>
                          <Ticket className="h-4 w-4" />
                        </span>
                        <div>
                          <p className="text-sm font-medium text-foreground">{savedCouponCode ? "Cupom aplicado" : "Adicionar cupom"}</p>
                          <p className="text-xs text-muted-foreground">{savedCouponCode ? savedCouponCode : "Se você tiver um código promocional"}</p>
                        </div>
                      </div>
                      <span className="text-sm font-semibold text-primary">{savedCouponCode ? "Editar" : "Adicionar"}</span>
                    </button>

                    {referralProgram?.isActive && (
                      <div className="mb-4 rounded-2xl border border-border bg-background p-3.5 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="flex h-9 w-9 min-h-9 min-w-9 shrink-0 self-center items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600">
                              <Share2 className="h-4 w-4" />
                            </span>
                            <div>
                              <p className="text-sm font-medium text-foreground">Código de indicação</p>
                              <p className="text-[11px] text-muted-foreground">
                                {appliedReferralCode
                                  ? `Código ${appliedReferralCode} ativo na 1ª compra`
                                  : "Ganhe desconto na sua 1ª compra"}
                              </p>
                            </div>
                          </div>
                          {appliedReferralCode && (
                            <button
                              type="button"
                              onClick={() => {
                                setAppliedReferralCode("");
                                setReferralCodeInput("");
                                setReferralValidationError("");
                                clearReferralCode();
                              }}
                              className="text-xs font-semibold text-destructive hover:underline"
                            >
                              Remover
                            </button>
                          )}
                        </div>

                        {!appliedReferralCode && (
                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={referralCodeInput}
                              onChange={(e) =>
                                setReferralCodeInput(e.target.value.toUpperCase())
                              }
                              placeholder="Digite o código do amigo"
                              className="h-9 flex-1 rounded-xl border border-border bg-secondary/40 px-3 text-sm uppercase text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
                            />
                            <button
                              type="button"
                              disabled={isValidatingReferral || !referralCodeInput.trim()}
                              onClick={() => handleApplyReferralCode()}
                              className="h-9 rounded-xl bg-primary px-3.5 text-xs font-semibold text-primary-foreground disabled:opacity-50"
                            >
                              {isValidatingReferral ? "..." : "Aplicar"}
                            </button>
                          </div>
                        )}

                        {referralValidationError && (
                          <p className="text-xs text-destructive">{referralValidationError}</p>
                        )}

                        {appliedReferralCode &&
                          referralProgram.minOrderValue > 0 &&
                          effectiveTotalPrice < referralProgram.minOrderValue && (
                            <p className="text-xs text-amber-600">
                              Pedido mínimo de {formatPrice(referralProgram.minOrderValue)} para aplicar o desconto de indicação.
                            </p>
                          )}

                        {myReferralCreditBalance > 0 && (
                          <label className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 cursor-pointer">
                            <div className="flex items-center gap-2">
                              <Gift className="h-4 w-4 text-emerald-600 shrink-0" />
                              <div>
                                <p className="text-xs font-semibold text-emerald-900">
                                  Usar saldo Indique e Ganhe
                                </p>
                                <p className="text-[11px] text-emerald-700">
                                  Disponível: {formatPrice(myReferralCreditBalance)}
                                </p>
                              </div>
                            </div>
                            <input
                              type="checkbox"
                              checked={useReferralCredit}
                              onChange={(e) => setUseReferralCredit(e.target.checked)}
                              className="h-4 w-4 accent-emerald-600"
                            />
                          </label>
                        )}
                      </div>
                    )}

                    <div className="space-y-3">
                      {paymentOptions.length === 0 && (
                        <div className="rounded-xl border border-dashed p-4 text-center text-sm text-muted-foreground">
                          {!paymentSettings && isFetchingStoreSettings ? (
                            <span className="inline-flex items-center gap-2">
                              <Loader2 className="h-4 w-4 animate-spin" />
                              Carregando formas de pagamento...
                            </span>
                          ) : !paymentSettings ? (
                            "Não foi possível carregar as formas de pagamento. Verifique sua conexão e atualize a página."
                          ) : (
                            "Esta loja ainda não configurou formas de pagamento."
                          )}
                        </div>
                      )}
                      {paymentOptions.map((option) => {
                        const Icon = option.icon;
                        const isSelected = paymentMethod === option.value;

                        return (
                          <button
                            key={option.value}
                            onClick={() => {
                              setPaymentMethod(option.value);
                              if (option.value === "Cartão de Crédito") {
                                if (paymentMethod !== "Cartão de Crédito") {
                                  setCreditMode("avista");
                                  setCreditInstallments(1);
                                }
                                setIsCreditModalOpen(true);
                              } else if (option.value === "Dinheiro") {
                                setTempChangeFor(changeFor);
                                setIsCashModalOpen(true);
                              }
                            }}
                            className={`flex w-full items-center justify-between rounded-2xl border px-4 py-4 text-left transition-colors ${isSelected ? "border-primary bg-primary/5" : "border-border bg-background"
                              }`}
                          >
                            <div className="flex items-center gap-3">
                              <div
                                className={`flex h-10 w-10 items-center justify-center rounded-xl ${isSelected ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground"
                                  }`}
                              >
                                <Icon className="h-5 w-5" />
                              </div>
                              <div>
                                <div className="flex items-center gap-2">
                                  <p className="text-sm font-semibold text-foreground">{option.title}</p>
                                  {option.highlight && (
                                    <span className="rounded-md bg-primary/10 px-2 py-0.5 text-[10px] font-bold text-primary">
                                      {option.highlight}
                                    </span>
                                  )}
                                </div>
                                <p className="text-xs text-muted-foreground">
                                  {isSelected && option.value === "Dinheiro"
                                    ? (needsChange === "sim" && changeFor
                                      ? `Troco para R$ ${changeFor}${parseCurrencyInput(changeFor) > finalTotal ? ` (Troco de ${formatPrice(parseCurrencyInput(changeFor) - finalTotal)})` : ""}`
                                      : "Não preciso de troco")
                                    : isSelected && option.value === "Cartão de Crédito" && creditMode === "parcelado" && creditInstallments > 1
                                    ? `${creditInstallments}x de ${formatPrice(((effectiveTotalPrice + (deliveryFee || 0)) * (1 + (creditInstallmentsOptions.find(i => i.value === creditInstallments)?.interest || 0) / 100)) / creditInstallments)}`
                                    : option.subtitle}
                                </p>
                              </div>
                            </div>
                            <div
                              className={`flex h-5 w-5 items-center justify-center rounded-full border-2 ${isSelected ? "border-primary bg-primary" : "border-muted-foreground/30"
                                }`}
                            >
                              {isSelected && <Check className="h-3.5 w-3.5 text-primary-foreground" />}
                            </div>
                          </button>
                        );
                      })}
                    </div>

                  </div>

                  <LoyaltyCardWidget
                    customerPhone={phone}
                    orderAmount={effectiveTotalPrice}
                    selectedReward={redeemedReward}
                    onApplyRewardCoupon={(coupon) => {
                      setCouponCode(coupon);
                      setSavedCouponCode(coupon);
                    }}
                    onApplyDiscountValue={(discount) => {
                      setLoyaltyDiscount(discount);
                    }}
                    onRewardRedeemed={(reward) => {
                      if (!reward) {
                        clearPersistedLoyaltyRedemption();
                        setLoyaltyDiscount(0);
                      }
                      setRedeemedReward(reward);
                    }}
                  />

                  <div className="rounded-3xl bg-card p-4 text-sm shadow-sm">
                    <h3 className="mb-3 text-sm font-semibold text-foreground impact:text-xs impact:font-extrabold impact:uppercase impact:tracking-[0.14em]">Resumo</h3>
                    <div className="space-y-2">
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Subtotal</span>
                        <span className="font-medium text-foreground">{formatPrice(effectiveTotalPrice)}</span>
                      </div>
                      {savedCouponCode && (
                        <div className="flex justify-between text-primary">
                          <span>Cupom ({savedCouponCode})</span>
                          <span className="font-medium">
                            {couponData?.type === 'FREE_SHIPPING' ? 'Frete Grátis' : `-${formatPrice(couponData?.discountAmount || 0)}`}
                          </span>
                        </div>
                      )}
                      {loyaltyDiscount > 0 && (
                        <div className="flex justify-between text-emerald-600 font-bold">
                          <span>Fidelidade</span>
                          <span className="font-medium">-{formatPrice(loyaltyDiscount)}</span>
                        </div>
                      )}
                      {referralDiscountAmount > 0 && (
                        <div className="flex justify-between text-emerald-600 font-bold">
                          <span>Indicação ({appliedReferralCode})</span>
                          <span className="font-medium">-{formatPrice(referralDiscountAmount)}</span>
                        </div>
                      )}
                      {referralCreditAmount > 0 && (
                        <div className="flex justify-between text-emerald-600 font-bold">
                          <span>Saldo Indique e Ganhe</span>
                          <span className="font-medium">-{formatPrice(referralCreditAmount)}</span>
                        </div>
                      )}
                      {paymentMethod === "PIX" && pixDiscount > 0 && (
                        <div className="flex justify-between text-primary">
                          <span>Desconto Pix</span>
                          <span className="font-medium">-{formatPrice(pixDiscount)}</span>
                        </div>
                      )}

                      {paymentMethod === "Cartão de Crédito" && selectedInstallment.interest > 0 && (
                        <div className="flex justify-between text-primary">
                          <span>Juros do cartão</span>
                          <span className="font-medium">+{selectedInstallment.interest.toFixed(2).replace(".", ",")}%</span>
                        </div>
                      )}
                      {paymentMethod === "Cartão de Débito" && debitFeePercent > 0 && (
                        <div className="flex justify-between text-primary">
                          <span>Taxa do cartão (débito)</span>
                          <span className="font-medium">+{debitFeePercent.toFixed(2).replace(".", ",")}%</span>
                        </div>
                      )}
                      {(paymentMethod === "Vale refeição" || paymentMethod === "Vale alimentação") && voucherFeePercent > 0 && (
                        <div className="flex justify-between text-primary">
                          <span>Taxa ({paymentMethod})</span>
                          <span className="font-medium">+{voucherFeePercent.toFixed(2).replace(".", ",")}%</span>
                        </div>
                      )}
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Entrega</span>
                        <span className="font-medium text-foreground">
                          {getDeliveryFeeDisplay()}
                        </span>
                      </div>
                      <div className="border-t border-border pt-3">
                        <div className="flex justify-between text-base">
                          <span className="font-semibold text-foreground">Total</span>
                          <span className="text-lg font-bold text-primary impact:font-impact impact:text-2xl impact:font-normal impact:leading-none impact:tracking-wide impact:text-foreground">{formatPrice(finalTotal)}</span>
                        </div>
                        {paymentMethod === "Cartão de Crédito" && creditMode === "parcelado" && (
                          <p className="mt-1 text-right text-xs text-muted-foreground">
                            {effectiveCreditInstallments}x de {formatPrice(finalTotal / effectiveCreditInstallments)}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {step === "confirmation" && (
                <div className="space-y-4 p-4">
                  <div className="rounded-3xl bg-card p-4 shadow-sm">
                    <h3 className="mb-3 text-sm font-semibold text-foreground impact:text-xs impact:font-extrabold impact:uppercase impact:tracking-[0.14em]">
                      {deliveryModality === "STORE_PICKUP" ? "Retirada" : "Entrega"}
                    </h3>
                    <div className="space-y-2 text-sm">
                      <div className="flex items-center gap-2 text-foreground">
                        <User className="h-4 w-4 text-primary" />
                        <span>{name}</span>
                      </div>
                      <div className="flex items-center gap-2 text-foreground">
                        <Phone className="h-4 w-4 text-primary" />
                        <span>{phone}</span>
                      </div>
                      <div className="flex items-start gap-2 text-foreground">
                        <MapPin className="mt-0.5 h-4 w-4 text-primary shrink-0" />
                        {deliveryModality === "STORE_PICKUP" ? (
                          <div>
                            <span className="font-semibold text-foreground">Retirada na loja</span>
                            {storeSettings && (
                              <p className="text-xs text-muted-foreground mt-0.5">
                                {storeSettings.street}, {storeSettings.number}
                                {storeSettings.complement ? ` - ${storeSettings.complement}` : ""} - {storeSettings.neighborhood}
                              </p>
                            )}
                          </div>
                        ) : (
                          <span>{savedAddressDisplay || "-"}</span>
                        )}
                      </div>
                      {orderNote.trim() && (
                        <div className="flex items-start gap-2 text-foreground">
                          <Pencil className="mt-0.5 h-4 w-4 text-primary" />
                          <span>{orderNote.trim()}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="rounded-3xl bg-card p-4 shadow-sm">
                    <h3 className="mb-3 text-sm font-semibold text-foreground impact:text-xs impact:font-extrabold impact:uppercase impact:tracking-[0.14em]">Itens do pedido</h3>
                    <div className="space-y-2">
                      {effectiveItems.map((item) => (
                        <div
                          key={`${item.product.id}-${item.selectedVariation ?? "default"}-${item.customizationLineId ?? ""}`}
                          className="flex items-start justify-between text-sm gap-3"
                        >
                          <div className="flex items-start gap-2 flex-1">
                            <span className="text-muted-foreground whitespace-nowrap">{item.quantity}x</span>
                            <div className="flex flex-col">
                              {item.product.isCombo ? (
                                <span className="mb-0.5 inline-block text-[10px] font-bold uppercase tracking-wider text-indigo-600">
                                  [Combo Especial]
                                </span>
                              ) : item.product.category ? (
                                <span className="mb-0.5 text-[10px] font-semibold uppercase tracking-wider text-primary">
                                  {item.product.category}
                                </span>
                              ) : null}
                              <span className="text-foreground">{item.product.name}</span>
                              {item.selectedVariation && (
                                <span className="text-xs text-muted-foreground">{item.selectedVariation}</span>
                              )}
                              {item.product.isCombo && item.product.comboItems && item.product.comboItems.length > 0 && (
                                <div className="mt-1 pl-2 border-l-2 border-indigo-200 space-y-0.5">
                                  {item.product.comboItems.map((ci, cIdx) => (
                                    <p key={cIdx} className="text-[11px] text-muted-foreground">
                                      • {(ci.quantity || 1) * item.quantity}x {ci.productName}
                                      {ci.variation ? ` (${ci.variation})` : ""}
                                    </p>
                                  ))}
                                </div>
                              )}
                              {item.isCustomized && item.customizationSnapshot?.stages && (
                                <div className="mt-1 pl-2 border-l-2 border-emerald-400 space-y-0.5">
                                  {item.customizationSnapshot.stages.map((stage: any, sIdx: number) => (
                                    <p key={sIdx} className="text-[11px] text-muted-foreground">
                                      <span className="font-semibold text-foreground">{stage.groupName}:</span>{" "}
                                      {(stage.options || []).map((o: any) => `${o.quantity > 1 ? `${o.quantity}x ` : ""}${o.name}${Number(o.totalPrice) > 0 ? ` (+${formatPrice(Number(o.totalPrice))})` : ""}`).join(", ")}
                                    </p>
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>
                          <div className="text-right flex flex-col items-end">
                            {item.product.isPromo && item.product.oldPrice && (
                              <span className="text-xs text-muted-foreground line-through">
                                {formatPrice(item.product.oldPrice * item.quantity)}
                              </span>
                            )}
                            <span className="font-medium text-foreground whitespace-nowrap">
                              {formatPrice(item.product.price * item.quantity)}
                            </span>
                          </div>
                        </div>
                      ))}
                      {redeemedReward && (
                        <div className="flex items-start justify-between text-sm gap-3 pt-2 border-t border-border/60">
                          <div className="flex items-start gap-2 flex-1">
                            <span className="text-emerald-600 font-bold whitespace-nowrap">1x</span>
                            <div className="flex flex-col">
                              <span className="mb-0.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-600">
                                Fidelidade
                              </span>
                              <span className="text-foreground font-medium">{redeemedReward.rewardTitle}</span>
                            </div>
                          </div>
                          <div className="text-right flex flex-col items-end">
                            <span className="font-bold text-emerald-600 whitespace-nowrap">
                              Grátis
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {referralProgram?.isActive && (
                    <div className="rounded-3xl bg-card p-4 shadow-sm space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <span className="flex h-9 w-9 min-h-9 min-w-9 shrink-0 self-center items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600">
                            <Share2 className="h-4 w-4" />
                          </span>
                          <div>
                            <p className="text-sm font-semibold text-foreground">Indique e Ganhe</p>
                            <p className="text-[11px] text-muted-foreground">
                              {appliedReferralCode
                                ? `Código ${appliedReferralCode} ativo na 1ª compra`
                                : "Informe um código de indicação para ganhar desconto"}
                            </p>
                          </div>
                        </div>
                        {appliedReferralCode && (
                          <button
                            type="button"
                            onClick={() => {
                              setAppliedReferralCode("");
                              setReferralCodeInput("");
                              setReferralValidationError("");
                              clearReferralCode();
                            }}
                            className="text-xs font-semibold text-destructive hover:underline shrink-0"
                          >
                            Remover
                          </button>
                        )}
                      </div>

                      {!appliedReferralCode && (
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={referralCodeInput}
                            onChange={(e) =>
                              setReferralCodeInput(e.target.value.toUpperCase())
                            }
                            placeholder="Digite o código do amigo"
                            className="h-9 flex-1 rounded-xl border border-border bg-secondary/40 px-3 text-sm uppercase text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
                          />
                          <button
                            type="button"
                            disabled={isValidatingReferral || !referralCodeInput.trim()}
                            onClick={() => handleApplyReferralCode()}
                            className="h-9 rounded-xl bg-primary px-3.5 text-xs font-semibold text-primary-foreground disabled:opacity-50"
                          >
                            {isValidatingReferral ? "..." : "Aplicar"}
                          </button>
                        </div>
                      )}

                      {referralValidationError && (
                        <p className="text-xs text-destructive">{referralValidationError}</p>
                      )}

                      {appliedReferralCode &&
                        referralProgram.minOrderValue > 0 &&
                        effectiveTotalPrice < referralProgram.minOrderValue && (
                          <p className="text-xs text-amber-600">
                            Pedido mínimo de {formatPrice(referralProgram.minOrderValue)} para aplicar o desconto de indicação.
                          </p>
                        )}

                      {myReferralCreditBalance > 0 && (
                        <label className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 cursor-pointer">
                          <div className="flex items-center gap-2">
                            <Gift className="h-4 w-4 text-emerald-600 shrink-0" />
                            <div>
                              <p className="text-xs font-semibold text-emerald-900">
                                Usar saldo Indique e Ganhe
                              </p>
                              <p className="text-[11px] text-emerald-700">
                                Disponível: {formatPrice(myReferralCreditBalance)}
                              </p>
                            </div>
                          </div>
                          <input
                            type="checkbox"
                            checked={useReferralCredit}
                            onChange={(e) => setUseReferralCredit(e.target.checked)}
                            className="h-4 w-4 accent-emerald-600"
                          />
                        </label>
                      )}
                    </div>
                  )}

                  <div className="rounded-3xl bg-card p-4 text-sm shadow-sm">
                    <h3 className="mb-3 text-sm font-semibold text-foreground impact:text-xs impact:font-extrabold impact:uppercase impact:tracking-[0.14em]">Pagamento e total</h3>
                    <div className="space-y-2">
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Forma de pagamento</span>
                        <span className="font-medium text-foreground">{paymentLabel}</span>
                      </div>
                      {paymentMethod === "Cartão de Crédito" && creditMode === "parcelado" && (
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Parcelamento</span>
                          <span className="font-medium text-foreground">
                            {effectiveCreditInstallments}x de {formatPrice(finalTotal / effectiveCreditInstallments)}
                          </span>
                        </div>
                      )}
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Subtotal</span>
                        <span className="font-medium text-foreground">{formatPrice(effectiveTotalPrice)}</span>
                      </div>
                      {savedCouponCode && (
                        <div className="flex justify-between text-primary">
                          <span>Cupom ({savedCouponCode})</span>
                          <span className="font-medium">
                            {couponData?.type === 'FREE_SHIPPING' ? 'Frete Grátis' : `-${formatPrice(couponData?.discountAmount || 0)}`}
                          </span>
                        </div>
                      )}
                      {redeemedReward && (
                        <div className="flex justify-between text-emerald-700 bg-emerald-50 px-2 py-1 rounded-lg border border-emerald-200 font-bold">
                          <span className="flex items-center gap-1.5">Fidelidade</span>
                          <span>{redeemedReward.rewardTitle}</span>
                        </div>
                      )}
                      {loyaltyDiscount > 0 && (
                        <div className="flex justify-between text-emerald-600 font-bold">
                          <span>Fidelidade</span>
                          <span className="font-medium">-{formatPrice(loyaltyDiscount)}</span>
                        </div>
                      )}
                      {referralDiscountAmount > 0 && (
                        <div className="flex justify-between text-emerald-600 font-bold">
                          <span>Indicação ({appliedReferralCode})</span>
                          <span className="font-medium">-{formatPrice(referralDiscountAmount)}</span>
                        </div>
                      )}
                      {referralCreditAmount > 0 && (
                        <div className="flex justify-between text-emerald-600 font-bold">
                          <span>Saldo Indique e Ganhe</span>
                          <span className="font-medium">-{formatPrice(referralCreditAmount)}</span>
                        </div>
                      )}
                      {paymentMethod === "PIX" && pixDiscount > 0 && (
                        <div className="flex justify-between text-primary">
                          <span>Desconto Pix</span>
                          <span className="font-medium">-{formatPrice(pixDiscount)}</span>
                        </div>
                      )}

                      {paymentMethod === "Cartão de Crédito" && selectedInstallment.interest > 0 && (
                        <div className="flex justify-between text-primary">
                          <span>Juros do cartão</span>
                          <span className="font-medium">+{selectedInstallment.interest.toFixed(2).replace(".", ",")}%</span>
                        </div>
                      )}
                      {paymentMethod === "Cartão de Débito" && debitFeePercent > 0 && (
                        <div className="flex justify-between text-primary">
                          <span>Taxa do cartão (débito)</span>
                          <span className="font-medium">+{debitFeePercent.toFixed(2).replace(".", ",")}%</span>
                        </div>
                      )}
                      {(paymentMethod === "Vale refeição" || paymentMethod === "Vale alimentação") && voucherFeePercent > 0 && (
                        <div className="flex justify-between text-primary">
                          <span>Taxa ({paymentMethod})</span>
                          <span className="font-medium">+{voucherFeePercent.toFixed(2).replace(".", ",")}%</span>
                        </div>
                      )}
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Entrega</span>
                        <span className="font-medium text-foreground">
                          {getDeliveryFeeDisplay()}
                        </span>
                      </div>
                      {deliveryModality !== "STORE_PICKUP" && deliveryEstimatedTime && (
                        <div className="flex justify-between text-primary mt-1 font-medium">
                          <span className="flex items-center gap-1.5"><Clock className="h-3.5 w-3.5" /> Estimativa de entrega</span>
                          <span>{deliveryEstimatedTime}</span>
                        </div>
                      )}
                      {paymentMethod === "Dinheiro" && needsChange === "sim" && changeFor && (
                        <>
                          <div className="flex justify-between">
                            <span className="text-muted-foreground">Troco para</span>
                            <span className="font-medium text-foreground">R$ {changeFor}</span>
                          </div>
                          {parseCurrencyInput(changeFor) > finalTotal && (
                            <div className="flex justify-between">
                              <span className="text-muted-foreground">Troco</span>
                              <span className="font-medium text-foreground">{formatPrice(parseCurrencyInput(changeFor) - finalTotal)}</span>
                            </div>
                          )}
                        </>
                      )}
                      <div className="border-t border-border pt-3">
                        <div className="flex justify-between text-base">
                          <span className="font-semibold text-foreground">Total</span>
                          <span className="text-lg font-bold text-primary impact:font-impact impact:text-2xl impact:font-normal impact:leading-none impact:tracking-wide impact:text-foreground">{formatPrice(finalTotal)}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="border-t border-border bg-card p-4">
              {step === "cart" &&
                (items.length > 0 ? (
                  <div>
                    <div className="mb-3 flex items-center justify-between text-sm">
                      <span className="text-muted-foreground">
                        Subtotal ({totalItems} {totalItems === 1 ? "item" : "itens"})
                      </span>
                      <span className="text-lg font-bold text-primary impact:font-impact impact:text-2xl impact:font-normal impact:leading-none impact:tracking-wide impact:text-foreground">{formatPrice(effectiveTotalPrice)}</span>
                    </div>
                    <button
                      type="button"
                      onClick={goToDelivery}
                      disabled={Boolean(minOrderSettings && !minOrderSettings.achieved)}
                      className={`w-full rounded-2xl py-3.5 text-sm font-bold impact:font-extrabold impact:uppercase impact:tracking-wide transition-colors ${
                        minOrderSettings && !minOrderSettings.achieved
                          ? "bg-muted text-muted-foreground cursor-not-allowed"
                          : "bg-primary text-primary-foreground"
                      }`}
                    >
                      {minOrderSettings && !minOrderSettings.achieved
                        ? `Faltam ${formatPrice(minOrderSettings.remaining)} para o pedido mínimo`
                        : "Continuar"}
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="w-full rounded-2xl bg-muted py-3.5 text-sm font-bold impact:font-extrabold impact:uppercase impact:tracking-wide text-muted-foreground"
                  >
                    Escolha os produtos para continuar
                  </button>
                ))}

              {step === "delivery" && (
                <button
                  type="button"
                  onClick={goToPayment}
                  className={`w-full rounded-2xl py-3.5 text-sm font-bold impact:font-extrabold impact:uppercase impact:tracking-wide bg-primary text-primary-foreground`}
                >
                  {!isContactValid
                    ? "Adicionar seus dados"
                    : deliveryModality !== "STORE_PICKUP" && !isAddressValid
                      ? "Cadastrar endereço de entrega"
                      : "Ir para pagamento"}
                </button>
              )}

              {step === "payment" && (
                <button
                  type="button"
                  onClick={goToConfirmation}
                  disabled={!isPaymentValid}
                  className={`w-full rounded-2xl py-3.5 text-sm font-bold impact:font-extrabold impact:uppercase impact:tracking-wide ${isPaymentValid ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
                    }`}
                >
                  Revisar pedido
                </button>
              )}

              {step === "confirmation" && (
                <>
                  {blockedPhoneError && (
                    <div className="mb-3 p-3.5 bg-rose-50 border border-rose-200 rounded-2xl flex items-start gap-3 text-left animate-in fade-in">
                      <AlertCircle className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" />
                      <div className="space-y-0.5">
                        <h4 className="text-xs font-bold text-rose-900">Telefone Bloqueado</h4>
                        <p className="text-xs text-rose-700 leading-relaxed">
                          {blockedPhoneError}
                        </p>
                      </div>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={finalizeOrder}
                    disabled={isSubmitting || Boolean(blockedPhoneError)}
                    className={`flex w-full items-center justify-center rounded-2xl py-3.5 text-sm font-bold impact:font-extrabold impact:uppercase impact:tracking-wide text-white transition-all ${
                      blockedPhoneError
                        ? "bg-rose-500/80 cursor-not-allowed opacity-90 shadow-none"
                        : "bg-primary text-primary-foreground disabled:opacity-70"
                    }`}
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Processando...
                      </>
                    ) : (
                      "Finalizar"
                    )}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {isAddressModalOpen && (
        <div className="fixed inset-0 z-[95] bg-black/40 md:flex md:justify-end">
          <div className="h-full w-full bg-background md:relative md:mr-0 md:h-full md:w-full md:max-w-md md:shadow-2xl">
            <div className="mx-auto flex h-full min-h-0 w-full max-w-md flex-col md:h-full">
              {isShowingSavedAddresses ? (
                <>
                  <div className="flex items-center gap-3 border-b border-border px-4 py-4">
                    <button
                      type="button"
                      onClick={() => {
                        setIsAddressModalOpen(false);
                        setIsShowingSavedAddresses(false);
                      }}
                      className="rounded-full p-1 text-muted-foreground"
                      aria-label="Voltar"
                    >
                      <ChevronLeft className="h-5 w-5" />
                    </button>
                    <h3 className="text-base font-semibold text-foreground impact:font-impact impact:text-xl impact:font-normal impact:uppercase impact:leading-[1.15] impact:tracking-wide">Endereços</h3>
                  </div>
                  <div className="min-h-0 flex-1 overflow-y-auto bg-[#f7f7f7] p-4 overscroll-contain">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingAddress(null);
                        setIsShowingSavedAddresses(false);
                      }}
                      className="mb-4 flex w-full items-center justify-between rounded-2xl border border-border bg-background px-4 py-4 text-left"
                    >
                      <div>
                        <p className="text-sm font-semibold text-foreground">Buscar novo endereço</p>
                        <p className="text-xs text-muted-foreground">Digite e selecione pelo Google</p>
                      </div>
                      <ChevronRight className="h-4 w-4 text-muted-foreground" />
                    </button>
                    <SavedAddressesList
                      addresses={savedAddresses}
                      selectedAddressId={structuredAddress?.id}
                      onSelect={handleSelectSavedAddress}
                      onEdit={handleEditSavedAddress}
                      onDelete={handleDeleteSavedAddress}
                    />
                  </div>
                </>
              ) : (
                <AddressSearch
                  onSave={handleSaveAddress}
                  onCancel={() => {
                    if (savedAddresses.length > 0 && !editingAddress) {
                      setIsShowingSavedAddresses(true);
                      return;
                    }
                    setEditingAddress(null);
                    setIsAddressModalOpen(false);
                  }}
                  initialAddress={editingAddress}
                />
              )}
            </div>
          </div>
        </div>
      )}

      <Dialog
        open={isFinishModalOpen}
        onOpenChange={(open) => {
          if (paymentMethod === "PIX" && !pixOnTerminal && !hasCopiedPix && !open) {
            return;
          }
          setIsFinishModalOpen(open);
        }}
      >
        <DialogContent
          showCloseButton={false}
          className="z-[120] h-full w-screen max-w-none rounded-none border-0 bg-[#5d5d5d]/85 p-0 shadow-none sm:h-auto sm:w-full sm:max-w-md sm:rounded-[32px] sm:border sm:border-border sm:bg-background sm:p-0 sm:shadow-2xl"
          onPointerDownOutside={(event) => {
            if (paymentMethod === "PIX" && !pixOnTerminal && !hasCopiedPix) event.preventDefault();
          }}
          onEscapeKeyDown={(event) => {
            if (paymentMethod === "PIX" && !pixOnTerminal && !hasCopiedPix) event.preventDefault();
          }}
        >
          <div className="flex h-full w-full flex-col sm:items-center sm:justify-center p-0 sm:p-0 overflow-auto">
            <div className="flex h-full w-full flex-col overflow-hidden bg-background sm:h-auto sm:max-h-[90dvh] sm:max-w-md sm:rounded-[32px] sm:shadow-2xl">
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 pb-6 pt-8 sm:px-8">
                <div className="mx-auto max-w-[320px] text-center">
                  <h3 className="text-[22px] font-bold leading-tight text-[#686868]">
                    Agora é só enviar seu pedido via WhatsApp
                  </h3>
                </div>

                <div className="mt-7">
                  <p className="text-[18px] font-bold text-[#666666]">Pedido #{finishOrderNumber}</p>
                  <p className="mt-1 text-[15px] text-[#7d7d7d]">
                    {finishDate.toLocaleDateString("pt-BR")} -{" "}
                    {finishDate.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
                  </p>
                  <p className="mt-2 text-[16px] text-[#666666]">{checkoutName}</p>
                  <p className="text-[16px] text-[#666666]">
                    Contato: <span className="font-semibold">{checkoutPhone}</span>
                  </p>
                  {checkoutDeliveryModality === "STORE_PICKUP" ? (
                    <div className="mt-1 text-[16px] text-[#666666] leading-[1.35]">
                      <span className="font-semibold text-foreground">Retirada na loja</span>
                      {storeSettings && (
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {storeSettings.street}, {storeSettings.number}
                          {storeSettings.complement ? ` - ${storeSettings.complement}` : ""} - {storeSettings.neighborhood}
                        </p>
                      )}
                    </div>
                  ) : (
                    <p className="mt-1 text-[16px] text-[#666666] leading-[1.35]">
                      Endereço: <span className="font-semibold">{checkoutAddress}</span>
                    </p>
                  )}
                  {checkoutDeliveryModality !== "STORE_PICKUP" && checkoutEstimatedTime && (
                    <p className="mt-1 text-[16px] leading-[1.35] flex items-center gap-1.5 text-primary">
                      <Clock className="h-4 w-4" />
                      Estimativa de entrega: <span className="font-semibold">{checkoutEstimatedTime}</span>
                    </p>
                  )}
                  {orderNote.trim() && (
                    <p className="mt-2 text-[16px] text-[#854D0E] bg-[#FEF9C3] p-3 rounded-lg leading-[1.35]">
                      <span className="font-bold">Observação:</span> {orderNote.trim()}
                    </p>
                  )}
                </div>

                <div className="mt-5 border-t border-[#e6e6e6] pt-5">
                  <div className="space-y-4">
                    {checkoutItems.map((item) => (
                      <div
                        key={`${item.product.id}-${item.selectedVariation ?? "default"}`}
                        className="flex items-start gap-3"
                      >
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#7b00ff] text-sm font-bold text-white">
                          {item.quantity}
                        </div>

                        <CartItemImage
                          productId={item.product.id}
                          productImage={item.product.image}
                          productName={item.product.name}
                          className="h-16 w-16 shrink-0 rounded-2xl bg-[#f4f4f4]"
                        />

                        <div className="min-w-0 flex-1">
                          {item.product.isCombo ? (
                            <span className="mb-1 inline-block text-[10px] font-bold uppercase tracking-wider text-indigo-600 bg-indigo-50 px-1.5 py-0.5 rounded">
                              Combo Especial
                            </span>
                          ) : item.product.category ? (
                            <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-primary">
                              {item.product.category}
                            </span>
                          ) : null}
                          <div className="flex items-start justify-between gap-3">
                            <p className="line-clamp-1 text-[15px] text-[#666666]">{item.product.name}</p>
                            <span className="shrink-0 text-[15px] font-semibold text-[#666666]">
                              {formatPrice(item.product.price * item.quantity)}
                            </span>
                          </div>
                          {item.selectedVariation && (
                            <p className="mt-1 text-[15px] text-[#8b8b8b]">1x {item.selectedVariation}</p>
                          )}
                          {item.product.isCombo && item.product.comboItems && item.product.comboItems.length > 0 && (
                            <div className="mt-1 pl-2 border-l-2 border-indigo-200 space-y-0.5">
                              {item.product.comboItems.map((ci, cIdx) => {
                                const chosen = item.comboSelections?.find((cs) => cs.productId === ci.productId);
                                const effectiveVariation = ci.variation || chosen?.variation;
                                return (
                                  <p key={cIdx} className="text-[12px] text-[#8b8b8b]">
                                    • {(ci.quantity || 1) * item.quantity}x {ci.productName}
                                    {effectiveVariation ? ` (${effectiveVariation})` : ""}
                                  </p>
                                );
                              })}
                            </div>
                          )}
                          {item.isCustomized && item.customizationSnapshot?.stages && (
                            <div className="mt-1 pl-2 border-l-2 border-emerald-400 space-y-0.5">
                              {item.customizationSnapshot.stages.map((stage: any, sIdx: number) => (
                                <p key={sIdx} className="text-[12px] text-[#8b8b8b]">
                                  <span className="font-semibold text-foreground">{stage.groupName}:</span>{" "}
                                  {(stage.options || []).map((o: any) => `${o.quantity > 1 ? `${o.quantity}x ` : ""}${o.name}${Number(o.totalPrice) > 0 ? ` (+${formatPrice(Number(o.totalPrice))})` : ""}`).join(", ")}
                                </p>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {checkoutOrderNote.trim() && (
                  <div className="mt-5 rounded-2xl bg-[#f7f7f7] p-4 text-[15px] text-[#666666]">
                    <p className="font-semibold">Observação do pedido</p>
                    <p className="mt-1 leading-[1.35]">{checkoutOrderNote.trim()}</p>
                  </div>
                )}

                <div className="mt-5 border-t border-[#e6e6e6] pt-5 text-[15px] text-[#666666]">
                  <div className="flex items-center justify-between gap-4">
                    <span>Total dos itens ({checkoutItems.length})</span>
                    <span className="font-semibold">{formatPrice(checkoutSubtotal)}</span>
                  </div>

                  {checkoutRedeemedReward && (
                    <div className="mt-1 flex items-center justify-between gap-4 text-emerald-700 bg-emerald-50 px-2.5 py-1.5 rounded-xl border border-emerald-200">
                      <span className="font-bold flex items-center gap-1.5">
                        Fidelidade
                      </span>
                      <span className="font-extrabold">{checkoutRedeemedReward.rewardTitle}</span>
                    </div>
                  )}

                  {checkoutLoyaltyDiscount > 0 && (
                    <div className="mt-1 flex items-center justify-between gap-4 text-emerald-600">
                      <span>Fidelidade</span>
                      <span className="font-semibold">-{formatPrice(checkoutLoyaltyDiscount)}</span>
                    </div>
                  )}

                  {checkoutReferralDiscount > 0 && (
                    <div className="mt-1 flex items-center justify-between gap-4 text-emerald-600">
                      <span>
                        Indicação{checkoutReferralCode ? ` (${checkoutReferralCode})` : ""}
                      </span>
                      <span className="font-semibold">-{formatPrice(checkoutReferralDiscount)}</span>
                    </div>
                  )}

                  {checkoutReferralCredit > 0 && (
                    <div className="mt-1 flex items-center justify-between gap-4 text-emerald-600">
                      <span>Saldo Indique e Ganhe</span>
                      <span className="font-semibold">-{formatPrice(checkoutReferralCredit)}</span>
                    </div>
                  )}

                  {checkoutPaymentMethod === "PIX" && checkoutPixDiscount > 0 && (
                    <div className="mt-1 flex items-center justify-between gap-4">
                      <span>Desconto PIX</span>
                      <span className="font-semibold">-{formatPrice(checkoutPixDiscount)}</span>
                    </div>
                  )}

                  <div className="mt-1 flex items-center justify-between gap-4">
                    <span>Frete</span>
                    <span className="font-semibold text-foreground">
                      {checkoutDeliveryFee === null ? "A combinar" : (checkoutDeliveryFee === 0 || couponData?.type === 'FREE_SHIPPING' ? "Grátis" : formatPrice(checkoutDeliveryFee))}
                    </span>
                  </div>

                  <div className="mt-1 flex items-center justify-between gap-4 text-[16px] font-bold">
                    <span>Total pedido</span>
                    <span>{formatPrice(checkoutTotal)}</span>
                  </div>
                </div>

                <div className="mt-6 space-y-1 text-[15px] text-[#666666]">
                  <p>
                    Pagamento: <span className="font-medium">{checkoutPaymentMethod === "PIX" && !pixOnTerminal ? "Online" : "Na Entrega"}</span>
                  </p>
                  <p>
                    Forma de pagamento: <span className="font-medium">{checkoutPaymentLabel}</span>
                  </p>
                  {(checkoutPaymentMethod === "cash" || checkoutPaymentMethod === "Dinheiro") && checkoutNeedsChange === "sim" && parseCurrencyInput(checkoutChangeFor) > checkoutTotal && (
                    <>
                      <p>
                        Troco para: <span className="font-medium">{formatPrice(parseCurrencyInput(checkoutChangeFor))}</span>
                      </p>
                      <p>
                        Valor do troco: <span className="font-medium">{formatPrice(parseCurrencyInput(checkoutChangeFor) - checkoutTotal)}</span>
                      </p>
                    </>
                  )}
                  {checkoutPaymentMethod === "PIX" && pixOnTerminal && (
                    <div className="mt-4 flex items-center justify-center gap-2 rounded-2xl border border-gray-100 bg-gray-50 p-4 text-center text-sm font-medium text-gray-600">
                      <QrCode className="h-4 w-4 shrink-0 text-primary" />
                      Pague no Pix na maquininha, na entrega ou retirada
                    </div>
                  )}
                  {checkoutPaymentMethod === "PIX" && !pixOnTerminal && (
                    <div className="hidden sm:flex flex-col items-center justify-center mt-4 rounded-2xl bg-gray-50 border border-gray-100 p-4 text-center space-y-2">
                      <span className="text-xs font-semibold uppercase tracking-wider text-gray-500 flex items-center gap-1.5">
                        <QrCode className="h-4 w-4 text-primary" /> Escaneie o QR Code com seu banco
                      </span>
                      {(() => {
                        const rawPixKey = storeSettings?.pixKey || PIX_KEY;
                        const payload = generatePixPayload({
                          key: rawPixKey,
                          keyType: storeSettings?.pixKeyType,
                          name: storeSettings?.storeName || storeSettings?.name || "PODI PEDIR",
                          city: storeSettings?.city || "SAO PAULO",
                          amount: checkoutTotal > 0 ? checkoutTotal : finalTotal,
                        });
                        const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(payload || rawPixKey)}`;
                        return (
                          <div className="rounded-xl border border-gray-200 bg-white p-2.5 shadow-sm">
                            <img
                              src={qrUrl}
                              alt="QR Code PIX"
                              className="h-44 w-44 object-contain"
                            />
                          </div>
                        );
                      })()}
                    </div>
                  )}
                </div>

                {referralProgram?.isActive && finishReferralLink?.eligible && finishReferralLink.code && (
                  <div className="mt-6 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 text-left space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="flex h-9 w-9 min-h-9 min-w-9 shrink-0 self-center items-center justify-center rounded-full bg-emerald-600 text-white">
                          <Share2 className="h-4 w-4" />
                        </span>
                        <div>
                          <p className="text-sm font-bold text-emerald-950">Indique e Ganhe!</p>
                          <p className="text-xs text-emerald-800">
                            Ganhe {formatPrice(Number(referralProgram.referrerRewardValue || 0))} de crédito por cada amigo indicado.
                          </p>
                        </div>
                      </div>
                      <span className="rounded-lg bg-white px-2.5 py-1 font-mono text-xs font-bold text-emerald-800 border border-emerald-200 shrink-0">
                        {finishReferralLink.code}
                      </span>
                    </div>
                    {Number(finishReferralLink.creditBalance || 0) > 0 && (
                      <p className="text-xs font-semibold text-emerald-800">
                        Seu saldo atual: {formatPrice(Number(finishReferralLink.creditBalance || 0))}
                      </p>
                    )}
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          const shareUrl = buildReferralShareUrl(finishReferralLink.code!);
                          navigator.clipboard?.writeText(shareUrl).catch(() => {});
                          setCopiedFinishRefLink(true);
                          setTimeout(() => setCopiedFinishRefLink(false), 2500);
                        }}
                        className="flex items-center justify-center gap-1.5 rounded-xl border border-emerald-300 bg-white py-2 text-xs font-semibold text-emerald-900 hover:bg-emerald-50"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        {copiedFinishRefLink ? "Link copiado!" : "Copiar link"}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const shareUrl = buildReferralShareUrl(finishReferralLink.code!);
                          const msg = buildReferralWhatsAppText({
                            code: finishReferralLink.code!,
                            shareUrl,
                            storeName: storeSettings?.storeName,
                            program: referralProgram,
                          });
                          openReferralWhatsAppShare(msg);
                        }}
                        className="flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        Compartilhar
                      </button>
                    </div>
                  </div>
                )}

                <p className="mx-auto mt-8 max-w-[290px] text-center text-[15px] leading-[1.35] text-[#7a7a7a]">
                  Clique no botão abaixo para encaminhar o pedido para o WhatsApp do vendedor.
                </p>
              </div>

              <div className="border-t border-[#e6e6e6] px-6 pb-[calc(env(safe-area-inset-bottom)+24px)] pt-4 sm:px-8 sm:pb-6 space-y-2.5">
                {checkoutPaymentMethod === "PIX" && !pixOnTerminal && !hasCopiedPix ? (
                  <button
                    type="button"
                    onClick={handleCopyPix}
                    className="flex w-full items-center justify-center gap-2 rounded-2xl bg-primary py-4 text-base font-bold impact:font-extrabold impact:uppercase impact:tracking-wide text-primary-foreground transition-all hover:brightness-105 active:scale-[0.99]"
                  >
                    <Copy className="h-5 w-5" />
                    Pix Copia e Cola
                  </button>
                ) : storeSettings?.phone?.replace(/\D/g, "") ? (
                  <button
                    type="button"
                    onClick={handleSendWhatsApp}
                    className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#0f766e] py-4 text-base font-bold impact:font-extrabold impact:uppercase impact:tracking-wide text-white shadow-md shadow-[#0f766e]/20 hover:brightness-105 active:scale-[0.99] transition-all"
                  >
                    <MessageCircle className="h-5 w-5" />
                    Enviar via WhatsApp
                  </button>
                ) : null}

              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {isContactModalOpen && (
        <div className="fixed inset-0 z-[95] bg-black/40 md:flex md:justify-end">
          <div className="h-full w-full bg-background md:relative md:mr-0 md:h-full md:w-full md:max-w-md md:shadow-2xl">
            <div className="mx-auto flex h-full min-h-0 w-full max-w-md flex-col md:h-full">
              <div className="flex items-center gap-3 border-b border-border px-4 py-4">
                <button type="button" onClick={() => setIsContactModalOpen(false)} className="rounded-full p-1 text-muted-foreground" aria-label="Voltar">
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <h3 className="text-base font-semibold text-foreground impact:font-impact impact:text-xl impact:font-normal impact:uppercase impact:leading-[1.15] impact:tracking-wide">Seus dados</h3>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto bg-[#f7f7f7] p-4 overscroll-contain">
                <div className="space-y-4">
                  <div>
                    <label className="mb-2 block text-sm font-medium text-foreground">Nome completo</label>
                    <input value={name} onChange={(e) => handleNameChange(e.target.value)} placeholder="Ex: João da Silva" className="h-14 w-full rounded-xl border border-border bg-background px-4 text-base outline-none focus:border-primary" />
                    {name.trim().length > 0 && !isNameValid && (
                      <p className="mt-1 text-xs text-destructive">Digite seu nome e sobrenome</p>
                    )}
                  </div>
                  <div>
                    <label className="mb-2 block text-sm font-medium text-foreground">Telefone com DDD</label>
                    <input type="text" inputMode="numeric" pattern="[0-9]*" autoComplete="tel" value={phone} onChange={(e) => handlePhoneChange(e.target.value)} placeholder="(00) 00000-0000" className="h-14 w-full rounded-xl border border-border bg-background px-4 text-base outline-none focus:border-primary" />
                  </div>
                </div>
              </div>
              <div className="border-t border-border bg-background p-4 pb-[calc(env(safe-area-inset-bottom)+16px)]">
                <button type="button" onClick={() => { handleSaveContact(); setIsContactModalOpen(false); }} disabled={!isContactValid} className="h-14 w-full rounded-xl bg-primary text-base font-bold text-primary-foreground disabled:opacity-50">
                  Confirmar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {isNoteModalOpen && (
        <div className="fixed inset-0 z-[95] flex flex-col justify-end bg-black/60 p-0 md:items-center md:justify-center md:p-4" onClick={() => setIsNoteModalOpen(false)}>
          <div
            className="relative flex max-h-[90dvh] w-full flex-col overflow-hidden rounded-t-2xl bg-card shadow-xl md:max-w-md md:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 border-b border-border px-4 py-4">
              <button type="button" onClick={() => setIsNoteModalOpen(false)} className="rounded-full p-1 text-muted-foreground" aria-label="Voltar">
                <X className="h-5 w-5" />
              </button>
              <h3 className="text-base font-semibold text-foreground impact:font-impact impact:text-xl impact:font-normal impact:uppercase impact:leading-[1.15] impact:tracking-wide">Observação do pedido</h3>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-4 overscroll-contain">
              <textarea
                value={orderNote}
                onChange={(e) => setOrderNote(e.target.value)}
                placeholder="Ex: tocar interfone, entregar na portaria, sem pressa..."
                rows={4}
                className="w-full resize-none rounded-xl border border-border bg-background px-4 py-3 text-base text-foreground placeholder:text-muted-foreground outline-none focus:border-primary"
              />
            </div>
            <div className="border-t border-border bg-background p-4 pb-[calc(env(safe-area-inset-bottom)+16px)]">
              <button type="button" onClick={() => setIsNoteModalOpen(false)} className="h-14 w-full rounded-xl bg-primary text-base font-bold text-primary-foreground">
                Confirmar
              </button>
            </div>
          </div>
        </div>
      )}


      {isCouponModalOpen && (
        <div className="fixed inset-0 z-[95] bg-black/40 md:flex md:justify-end">
          <div className="h-full w-full bg-background md:relative md:mr-0 md:h-full md:w-full md:max-w-md md:shadow-2xl">
            <div className="mx-auto flex h-full min-h-0 w-full max-w-md flex-col md:h-full">
              <div className="flex items-center gap-3 border-b border-border px-4 py-4">
                <button type="button" onClick={() => setIsCouponModalOpen(false)} className="rounded-full p-1 text-muted-foreground" aria-label="Voltar">
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <h3 className="text-base font-semibold text-foreground impact:font-impact impact:text-xl impact:font-normal impact:uppercase impact:leading-[1.15] impact:tracking-wide">Cupom de desconto</h3>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto bg-[#f7f7f7] p-4 overscroll-contain">
                <label className="mb-2 block text-sm font-medium text-foreground">Código do cupom</label>
                <input
                  value={couponCode}
                  onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                  placeholder="Digite seu cupom"
                  className="h-14 w-full rounded-xl border border-border bg-background px-4 text-base outline-none focus:border-primary"
                />
                
                {savedCouponCode && (
                  <div className="mt-4 rounded-xl border border-border bg-background p-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 text-sm text-foreground">
                        <Ticket className="h-4 w-4 text-primary" />
                        <span className="font-semibold">{savedCouponCode} aplicado</span>
                      </div>
                      <button type="button" onClick={handleRemoveCoupon} className="text-sm font-medium text-destructive">
                        Remover
                      </button>
                    </div>
                  </div>
                )}
              </div>
              <div className="border-t border-border bg-background p-4 pb-[calc(env(safe-area-inset-bottom)+16px)]">
                <button type="button" onClick={() => { handleSaveCoupon(); setIsCouponModalOpen(false); }} disabled={!couponCode.trim() || isValidatingCoupon} className="h-14 w-full rounded-xl bg-primary text-base font-bold text-primary-foreground disabled:opacity-50">
                  {isValidatingCoupon ? "Validando..." : "Aplicar"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {isCashModalOpen && (
        <div className="fixed inset-0 z-[95] flex flex-col justify-end bg-black/60 p-0 md:items-center md:justify-center md:p-4" onClick={() => setIsCashModalOpen(false)}>
          <div
            className="relative flex max-h-[90dvh] w-full flex-col overflow-hidden rounded-t-2xl bg-card shadow-xl md:max-w-md md:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-border px-4 py-4">
              <h3 className="text-base font-semibold text-foreground impact:font-impact impact:text-xl impact:font-normal impact:uppercase impact:leading-[1.15] impact:tracking-wide">Vai precisar de troco?</h3>
              <button
                type="button"
                onClick={() => setIsCashModalOpen(false)}
                className="rounded-full p-1 text-muted-foreground hover:bg-secondary hover:text-foreground"
                aria-label="Fechar"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-4 overscroll-contain">
              <p className="mb-4 text-sm text-muted-foreground">
                Total a pagar: <strong className="text-foreground">{formatPrice(finalTotal)}</strong>. Digite o valor que vai entregar em dinheiro:
              </p>
              <div className="relative mb-2">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground">R$</span>
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  value={tempChangeFor}
                  onChange={(e) => {
                    setTempChangeFor(formatCurrencyInput(e.target.value));
                  }}
                  className="h-14 w-full rounded-xl border border-border bg-background pl-10 pr-4 text-lg font-semibold outline-none focus:border-primary"
                  placeholder="0,00"
                  autoFocus
                />
              </div>

              {tempChangeFor.trim() && parseCurrencyInput(tempChangeFor) > 0 && parseCurrencyInput(tempChangeFor) < finalTotal && (
                <p className="mb-3 text-xs font-medium text-destructive">
                  O valor deve ser de no mínimo {formatPrice(finalTotal)}.
                </p>
              )}

              {parseCurrencyInput(tempChangeFor) > finalTotal && (
                <div className="mb-4 rounded-xl bg-primary/10 p-3 text-sm text-foreground">
                  <div className="flex justify-between font-medium">
                    <span className="text-muted-foreground">Seu troco será de:</span>
                    <span className="font-bold text-primary">{formatPrice(parseCurrencyInput(tempChangeFor) - finalTotal)}</span>
                  </div>
                </div>
              )}

              <div className="mt-4 space-y-2">
                <button
                  type="button"
                  onClick={() => {
                    setNeedsChange("sim");
                    setChangeFor(tempChangeFor);
                    setIsCashModalOpen(false);
                  }}
                  disabled={!tempChangeFor.trim() || parseCurrencyInput(tempChangeFor) < finalTotal}
                  className="h-14 w-full rounded-xl bg-primary text-base font-bold text-primary-foreground disabled:opacity-50"
                >
                  Confirmar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setNeedsChange("não");
                    setChangeFor("");
                    setTempChangeFor("");
                    setIsCashModalOpen(false);
                  }}
                  className="flex h-12 w-full items-center justify-center rounded-xl border border-border text-sm font-semibold text-foreground hover:bg-secondary"
                >
                  Não preciso de troco
                </button>
              </div>
            </div>
          </div>
        </div>
      )}


      {isCreditModalOpen && (
        <div className="fixed inset-0 z-[95] flex flex-col justify-end bg-black/60 p-0 md:items-center md:justify-center md:p-4" onClick={() => setIsCreditModalOpen(false)}>
          <div className="relative flex max-h-[90dvh] w-full flex-col overflow-hidden rounded-t-2xl bg-card shadow-xl md:max-w-md md:rounded-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center border-b border-border px-4 py-4">
              <h3 className="text-base font-semibold text-foreground impact:font-impact impact:text-xl impact:font-normal impact:uppercase impact:leading-[1.15] impact:tracking-wide">Pagamento no Crédito</h3>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-4 overscroll-contain">
              <div className={`grid ${creditInstallmentsOptions.filter(i => i.value >= 2).length > 0 ? 'grid-cols-2' : 'grid-cols-1'} gap-2 mb-4`}>
                <button
                  type="button"
                  onClick={() => {
                    setCreditMode("avista");
                    setCreditInstallments(1);
                    setIsCreditModalOpen(false);
                  }}
                  className={`rounded-xl border px-3 py-4 text-sm font-semibold ${creditMode === "avista" ? "border-primary bg-primary/10 text-primary" : "border-border bg-background text-foreground hover:bg-secondary"}`}
                >
                  À vista
                </button>
                {creditInstallmentsOptions.filter(i => i.value >= 2).length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setCreditMode("parcelado");
                      if (creditInstallments < 2) setCreditInstallments(2);
                    }}
                    className={`rounded-xl border px-3 py-4 text-sm font-semibold ${creditMode === "parcelado" ? "border-primary bg-primary/10 text-primary" : "border-border bg-background text-foreground hover:bg-secondary"}`}
                  >
                    Parcelado
                  </button>
                )}
              </div>

              {creditMode === "parcelado" && (
                <div className="space-y-2 pb-[calc(env(safe-area-inset-bottom)+16px)]">
                  {creditInstallmentsOptions.filter((installment) => installment.value >= 2).map((installment) => {
                    const totalInstallmentPrice = (effectiveTotalPrice + deliveryFee) * (1 + installment.interest / 100);
                    const perInstallment = totalInstallmentPrice / installment.value;
                    const isSelected = creditInstallments === installment.value;

                    return (
                      <button
                        key={installment.value}
                        type="button"
                        onClick={() => {
                          setCreditInstallments(installment.value);
                          setIsCreditModalOpen(false);
                        }}
                        className={`flex w-full items-center justify-between rounded-xl border px-4 py-4 text-left transition-colors ${isSelected ? "border-primary bg-primary/10" : "border-border bg-background hover:bg-secondary/60"}`}
                      >
                        <div>
                          <p className="text-sm font-semibold text-foreground">
                            {installment.value}x de {formatPrice(perInstallment)}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            + {installment.interest.toFixed(2).replace(".", ",")}%
                          </p>
                        </div>
                        <span className="text-sm font-semibold text-primary">
                          {formatPrice(totalInstallmentPrice)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {bumpProductModal && (
        <ProductVariationModal
          product={bumpProductModal}
          selectedOption={bumpSelectedVariation}
          onSelect={setBumpSelectedVariation}
          onClose={() => {
            setBumpProductModal(null);
            setBumpSelectedVariation(null);
          }}
          customConfirmLabel="Adicionar à sacola"
        />
      )}

      {bumpDetailsProduct && (
        <ProductDetailsModal product={bumpDetailsProduct} onClose={() => setBumpDetailsProduct(null)} />
      )}

      <LoyaltyRedeemPromptModal
        customerPhone={phone}
        isCartOpen={isCartOpen}
        isFinishModalOpen={isFinishModalOpen}
        isBlockedByOtherModal={isStoreClosedModalOpen}
        selectedReward={redeemedReward}
        onRedeem={(reward) => {
          if (reward.couponCode) {
            setCouponCode(reward.couponCode);
            setSavedCouponCode(reward.couponCode);
          }
          setLoyaltyDiscount(reward.discountValue || 0);
          setRedeemedReward({
            rewardType: reward.rewardType,
            rewardTitle: reward.rewardTitle,
          });
          toast.success(`Prêmio ativado neste pedido: ${reward.rewardTitle}`);
        }}
      />
    </>
  );
};

export default CartSidebar;
