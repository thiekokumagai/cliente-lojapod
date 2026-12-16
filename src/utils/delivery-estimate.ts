/**
 * Prazo de entrega configurável por loja (admin → Frete → "Prazo de entrega").
 * Fica salvo em `deliveryRanges.estimate` (campo JSON já existente, sem migration):
 *  - ADD:   tempo de rota do Google + `min` a `max` minutos, arredondados para múltiplos de 5;
 *  - FIXED: prazo fixo, "min a max minutos" ou "até max minutos" (sem `min`), sem usar a rota.
 * Configuração ausente ou inválida volta para o padrão histórico (somar 15 a 25 min).
 *
 * Mantenha em sincronia com admin-lojapod/src/utils/delivery-estimate.ts (prévia no admin).
 */
export type DeliveryEstimateMode = "ADD" | "FIXED";

export interface DeliveryEstimateConfig {
  mode: DeliveryEstimateMode;
  /** ADD: obrigatório. FIXED: opcional (null = "até max minutos"). */
  min: number | null;
  max: number;
}

export const DELIVERY_ESTIMATE_LIMIT_MINUTES = 240;

export const DEFAULT_DELIVERY_ESTIMATE: DeliveryEstimateConfig = { mode: "ADD", min: 15, max: 25 };

function toMinutes(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isInteger(n) || n < 0 || n > DELIVERY_ESTIMATE_LIMIT_MINUTES) return Number.NaN;
  return n;
}

/** Lê `deliveryRanges.estimate` com segurança; qualquer valor inválido vira o padrão. */
export function normalizeDeliveryEstimate(raw: unknown): DeliveryEstimateConfig {
  if (!raw || typeof raw !== "object") return DEFAULT_DELIVERY_ESTIMATE;
  const { mode, min, max } = raw as Record<string, unknown>;
  if (mode !== "ADD" && mode !== "FIXED") return DEFAULT_DELIVERY_ESTIMATE;

  const minMinutes = toMinutes(min);
  const maxMinutes = toMinutes(max);
  if (Number.isNaN(minMinutes) || maxMinutes === null || Number.isNaN(maxMinutes)) {
    return DEFAULT_DELIVERY_ESTIMATE;
  }
  if (mode === "ADD" && minMinutes === null) return DEFAULT_DELIVERY_ESTIMATE;
  if (mode === "FIXED" && maxMinutes === 0) return DEFAULT_DELIVERY_ESTIMATE;
  if (minMinutes !== null && maxMinutes < minMinutes) return DEFAULT_DELIVERY_ESTIMATE;

  return { mode, min: minMinutes, max: maxMinutes };
}

function formatRange(min: number | null, max: number): string {
  if (!min) return `até ${max} minutos`;
  if (min === max) return `${max} minutos`;
  return `${min} a ${max} minutos`;
}

/**
 * Texto do prazo mostrado ao cliente.
 * @param routeMinutes tempo de carro da rota (Google); só é usado no modo ADD.
 * @returns null quando não há como estimar (modo ADD sem tempo de rota).
 */
export function formatDeliveryEstimate(
  config: DeliveryEstimateConfig,
  routeMinutes?: number | null,
): string | null {
  if (config.mode === "FIXED") return formatRange(config.min, config.max);

  if (!routeMinutes || routeMinutes <= 0) return null;
  const min = Math.ceil((routeMinutes + (config.min ?? 0)) / 5) * 5;
  const max = Math.ceil((routeMinutes + config.max) / 5) * 5;
  return min === max ? `${max} minutos` : `${min} a ${max} minutos`;
}
