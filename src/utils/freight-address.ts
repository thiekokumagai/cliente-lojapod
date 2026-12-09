export interface FreightAddressInput {
  street?: string;
  logradouro?: string;
  mainText?: string;
  number?: string;
  numero?: string;
  neighborhood?: string;
  bairro?: string;
  city?: string;
  cidade?: string;
  state?: string;
  uf?: string;
  secondaryText?: string;
  fullText?: string;
  complement?: string;
  complemento?: string;
  cep?: string;
}

/** Valores que a loja grava quando o cliente não informou (não ajudam o Google a achar o endereço). */
const PLACEHOLDER_NEIGHBORHOOD = new Set(["local"]);

/**
 * Normaliza o endereço de destino para envio à API do Google Maps (computeRoutes).
 * Remove complementos/referências, trata números "s/n", evita duplicação de número na rua.
 * Com número não manda o bairro: o bairro do autocompletar costuma estar errado em avenidas longas
 * (Av. Pres. Ernesto Geisel 5387 vinha como "Centro" e o Google media menos de 4 km em vez de 6,1 km).
 * Sem número, o CEP (quando válido) ou o bairro ajudam a achar o trecho da rua.
 * Mesma regra de `api-lojapod/src/modules/orders/domain/utils/freight-address.ts`.
 */
export function formatFreightDestinationAddress(
  address: FreightAddressInput | string | null | undefined
): string {
  if (!address) return "";

  if (typeof address === "string") {
    return cleanAddressString(address);
  }

  const rawStreet = (address.street || address.logradouro || address.mainText || "").trim();
  const rawNum = (address.number || address.numero || "").trim();
  const neighborhood = (address.neighborhood || address.bairro || "").trim();
  const city = (address.city || address.cidade || "").trim();
  const state = (address.state || address.uf || "").trim();
  const secondaryText = (address.secondaryText || "").trim();
  const fullText = (address.fullText || "").trim();

  if (rawStreet) {
    let street = cleanStreetName(rawStreet);

    const hasNumber = isValidNumber(rawNum);
    if (hasNumber) {
      const numAtEndRegex = new RegExp(`(?:,\\s*|\\s+)(?:n[ºo]?\\s*)?${escapeRegExp(rawNum)}$`, "i");
      if (!numAtEndRegex.test(street)) {
        street = `${street}, ${rawNum}`;
      }
    }

    // Só o texto do autocompletar, sem cidade/UF separadas: é o que dá para mandar
    if (secondaryText && !city && !state) {
      const parts = [street, secondaryText].filter(Boolean);
      return cleanAddressString(parts.join(", "));
    }

    let locator = "";
    if (!hasNumber) {
      const cep = (address.cep || "").replace(/\D/g, "");
      if (cep.length === 8 && !/^0+$/.test(cep)) {
        locator = `CEP ${cep.slice(0, 5)}-${cep.slice(5)}`;
      } else if (!PLACEHOLDER_NEIGHBORHOOD.has(neighborhood.toLowerCase())) {
        locator = neighborhood;
      }
    }

    const parts = [street, locator, city, state].filter(Boolean);
    return cleanAddressString(parts.join(", "));
  }

  if (fullText) {
    return cleanAddressString(fullText);
  }

  return "";
}

function isValidNumber(num: string): boolean {
  if (!num) return false;
  const clean = num.toLowerCase().replace(/[^a-z0-9]/g, "");
  return clean !== "" && clean !== "sn" && clean !== "0" && clean !== "semnumero";
}

function cleanStreetName(street: string): string {
  return street.replace(/,?\s*(?:s\/n|sn|sem\s*n[úu]mero)\.?$/i, "").trim();
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function cleanAddressString(addrStr: string): string {
  if (!addrStr) return "";

  let cleaned = addrStr.replace(/(?:,\s*|\s+)(?:s\/n|sn|sem\s*n[úu]mero)\.?(?=,|$)/gi, "");
  cleaned = cleaned.replace(/,\s*,/g, ",").replace(/\s+/g, " ").trim();
  cleaned = cleaned.replace(/,\s*$/, "");

  return cleaned;
}
