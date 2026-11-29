/**
 * Cache local (24h) da estimativa de entrega por ID do pedido.
 * Guarda apenas a string de tempo estimado (ex.: "30 a 40 minutos"), sem dados pessoais,
 * para sobreviver à saída da CartSidebar nos pagamentos online (Mercado Pago e InfinitePay).
 */
const STORAGE_KEY = "lojapod-order-delivery-estimates-v1";
const TTL_MS = 24 * 60 * 60 * 1000;

interface StoredEstimate {
  value: string;
  savedAt: number;
}

function readMap(): Record<string, StoredEstimate> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object") return {};

    const now = Date.now();
    const fresh: Record<string, StoredEstimate> = {};
    for (const [id, entry] of Object.entries(parsed)) {
      const item = entry as Partial<StoredEstimate> | null;
      if (
        item &&
        typeof item.value === "string" &&
        item.value.trim() !== "" &&
        typeof item.savedAt === "number" &&
        now - item.savedAt < TTL_MS
      ) {
        fresh[id] = { value: item.value.trim(), savedAt: item.savedAt };
      }
    }
    return fresh;
  } catch {
    return {};
  }
}

function writeMap(map: Record<string, StoredEstimate>): void {
  try {
    if (Object.keys(map).length === 0) {
      localStorage.removeItem(STORAGE_KEY);
    } else {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
    }
  } catch {
    // storage cheio/bloqueado: segue sem persistência local
  }
}

export function saveOrderDeliveryEstimate(orderId: string, estimatedTimeStr?: string | null): void {
  const value = estimatedTimeStr?.trim();
  if (!orderId || !value) return;
  const map = readMap();
  map[orderId] = { value, savedAt: Date.now() };
  writeMap(map);
}

export function getOrderDeliveryEstimate(orderId?: string | null): string | null {
  if (!orderId) return null;
  const map = readMap();
  return map[orderId]?.value ?? null;
}
