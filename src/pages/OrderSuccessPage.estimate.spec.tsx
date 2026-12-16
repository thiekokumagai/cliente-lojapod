import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import OrderSuccessPage from "./OrderSuccessPage";
import {
  getOrderDeliveryEstimate,
  saveOrderDeliveryEstimate,
} from "@/utils/order-delivery-estimate";

vi.mock("react-router-dom", () => ({
  useParams: () => ({ id: "order-lp-1" }),
  useSearchParams: () => [new URLSearchParams("")],
  useNavigate: () => vi.fn(),
}));

const getStoreOrder = vi.fn();
vi.mock("@/services/orders", () => ({
  ordersService: {
    getStoreOrder: (id: string) => getStoreOrder(id),
    checkPaymentStatus: vi.fn(),
  },
}));
vi.mock("@/services/order-socket", () => ({ subscribeToOrderStatus: () => () => {} }));
const settingsState: { deliveryRanges?: Record<string, unknown> } = {};
vi.mock("@/hooks/useStoreSettings", () => ({
  useStoreSettings: () => ({
    data: {
      storeName: "Loja Pod Demo",
      phone: "(67) 99999-0000",
      deliveryOriginCep: "79000-000",
      deliveryRanges: settingsState.deliveryRanges,
    },
  }),
}));

const calculateFreight = vi.fn();
vi.mock("@/hooks/use-calculator-freight", () => ({
  useFreight: () => ({
    calculate: (...args: unknown[]) => calculateFreight(...args),
    loading: false,
    error: null,
    distanceKm: null,
    price: null,
  }),
}));

const onlineOrder = (overrides: Record<string, unknown> = {}) => ({
  id: "order-lp-1",
  orderNumber: 8001,
  status: "PENDING",
  paymentStatus: "PAID",
  paymentType: "online",
  paymentMethod: "pix",
  onlineGateway: "MERCADOPAGO",
  customerName: "Cliente Teste",
  customerPhone: "(67) 99263-2203",
  street: "Rua Afonso Pena",
  number: "1000",
  neighborhood: "Centro",
  city: "Campo Grande",
  state: "MS",
  freight: 15,
  itemsTotal: 100,
  totalOrder: 115,
  createdAt: "2026-11-28T15:00:00.000Z",
  items: [{ productName: "Produto", quantity: 1, price: 100 }],
  ...overrides,
});

describe("OrderSuccessPage (Loja Pod): estimativa de entrega nos pagamentos online", () => {
  beforeEach(() => {
    localStorage.clear();
    settingsState.deliveryRanges = undefined;
    getStoreOrder.mockReset();
    calculateFreight.mockReset();
  });

  afterEach(() => {
    cleanup();
    localStorage.clear();
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it.each([
    ["Mercado Pago PIX", { paymentMethod: "pix", onlineGateway: "MERCADOPAGO" }],
    ["Mercado Pago Cartão", { paymentMethod: "credit", onlineGateway: "MERCADOPAGO" }],
    ["InfinitePay Cartão", { paymentMethod: "credit", onlineGateway: "INFINITEPAY" }],
  ])(
    "%s: inclui a estimativa salva no checkout na tela e no WhatsApp sem recalcular frete",
    async (_label, overrides) => {
      saveOrderDeliveryEstimate("order-lp-1", "30 a 40 minutos");
      getStoreOrder.mockResolvedValue(onlineOrder(overrides));
      const open = vi.spyOn(window, "open").mockImplementation(() => null);

      render(<OrderSuccessPage />);

      expect(await screen.findByText("30 a 40 minutos")).toBeInTheDocument();
      expect(calculateFreight).not.toHaveBeenCalled();

      fireEvent.click(screen.getByText("Enviar comprovante no WhatsApp"));
      expect(open).toHaveBeenCalledTimes(1);

      const url = String(open.mock.calls[0][0]);
      const text = decodeURIComponent(url.slice(url.indexOf("text=") + 5));
      expect(text).toContain(
        "Contato: (67) 99263-2203\nEstimativa de entrega: 30 a 40 minutos\nNúmero do pedido: 8001",
      );
    },
  );

  it("recalcula uma única vez em fallback com useFreight quando o cache está vazio", async () => {
    vi.stubEnv("VITE_GOOGLE_MAPS_KEY", "test-key");
    getStoreOrder.mockResolvedValue(onlineOrder({ paymentMethod: "credit", onlineGateway: "MERCADOPAGO" }));
    calculateFreight.mockResolvedValue({
      distanceKm: 4.5,
      duration: "900s",
      freightPrice: 15,
      error: null,
      estimatedTimeStr: "30 a 40 minutos",
    });
    const open = vi.spyOn(window, "open").mockImplementation(() => null);

    render(<OrderSuccessPage />);

    expect(await screen.findByText("30 a 40 minutos")).toBeInTheDocument();
    await waitFor(() => expect(calculateFreight).toHaveBeenCalledTimes(1));
    expect(getOrderDeliveryEstimate("order-lp-1")).toBe("30 a 40 minutos");

    fireEvent.click(screen.getByText("Enviar comprovante no WhatsApp"));
    const url = String(open.mock.calls[0][0]);
    const text = decodeURIComponent(url.slice(url.indexOf("text=") + 5));
    expect(text).toContain("Estimativa de entrega: 30 a 40 minutos");
  });

  it("não exibe, não recalcula nem envia estimativa quando o pedido é retirada na loja (STORE_PICKUP)", async () => {
    vi.stubEnv("VITE_GOOGLE_MAPS_KEY", "test-key");
    saveOrderDeliveryEstimate("order-lp-1", "30 a 40 minutos");
    getStoreOrder.mockResolvedValue(onlineOrder({ deliveryModality: "STORE_PICKUP" }));
    const open = vi.spyOn(window, "open").mockImplementation(() => null);

    render(<OrderSuccessPage />);

    fireEvent.click(await screen.findByText("Enviar comprovante no WhatsApp"));
    const url = String(open.mock.calls[0][0]);
    const text = decodeURIComponent(url.slice(url.indexOf("text=") + 5));
    expect(text).not.toContain("Estimativa de entrega:");
    expect(calculateFreight).not.toHaveBeenCalled();
  });

  it.each(["COMPLETED", "CANCELLED"])(
    "não dispara recálculo de frete em pedido %s sem cache",
    async (status) => {
      vi.stubEnv("VITE_GOOGLE_MAPS_KEY", "test-key");
      getStoreOrder.mockResolvedValue(onlineOrder({ status }));

      render(<OrderSuccessPage />);

      await screen.findByText("Enviar comprovante no WhatsApp");
      expect(calculateFreight).not.toHaveBeenCalled();
    },
  );
  it("prazo fixo no admin: mostra e envia o valor configurado sem consultar o Google", async () => {
    vi.stubEnv("VITE_GOOGLE_MAPS_KEY", "test-key");
    settingsState.deliveryRanges = { ranges: [], estimate: { mode: "FIXED", min: null, max: 60 } };
    getStoreOrder.mockResolvedValue(onlineOrder());
    const open = vi.spyOn(window, "open").mockImplementation(() => null);

    render(<OrderSuccessPage />);

    expect(await screen.findByText("até 60 minutos")).toBeInTheDocument();
    expect(calculateFreight).not.toHaveBeenCalled();

    fireEvent.click(screen.getByText("Enviar comprovante no WhatsApp"));
    const url = String(open.mock.calls[0][0]);
    const text = decodeURIComponent(url.slice(url.indexOf("text=") + 5));
    expect(text).toContain("Estimativa de entrega: até 60 minutos");
  });

  it("prazo fixo no admin: o prazo salvo no checkout continua valendo", async () => {
    settingsState.deliveryRanges = { estimate: { mode: "FIXED", min: 50, max: 60 } };
    saveOrderDeliveryEstimate("order-lp-1", "30 a 40 minutos");
    getStoreOrder.mockResolvedValue(onlineOrder());

    render(<OrderSuccessPage />);

    expect(await screen.findByText("30 a 40 minutos")).toBeInTheDocument();
    expect(screen.queryByText("50 a 60 minutos")).not.toBeInTheDocument();
  });
});
