import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { useStoreSettings } from "@/hooks/useStoreSettings";

interface AgeGateState {
  confirmed: boolean;
  confirm: () => void;
}

const AgeGateContext = createContext<AgeGateState | null>(null);

/**
 * Resposta "Sim" da pergunta de 18 anos, compartilhada com o que só deve começar depois dela (ex.: efeito
 * ao abrir a loja). Fica só na memória da página: abrir ou recarregar a loja pergunta de novo.
 */
export function AgeGateProvider({ children }: { children: ReactNode }) {
  const [confirmed, setConfirmed] = useState(false);
  const value = useMemo(() => ({ confirmed, confirm: () => setConfirmed(true) }), [confirmed]);
  return <AgeGateContext.Provider value={value}>{children}</AgeGateContext.Provider>;
}

const noop = () => {};

export function useAgeGate() {
  const ctx = useContext(AgeGateContext);
  const { data: settings, dataUpdatedAt, isError } = useStoreSettings();
  const enabled = !!settings?.ageVerificationEnabled;
  const confirmed = ctx?.confirmed ?? false;
  // O cache do navegador pode estar velho (opção ligada depois): só decide com a resposta da API desta
  // abertura. Se a API falhar, vale o que estiver em cache.
  const settingsKnown = settings !== undefined && (dataUpdatedAt > 0 || isError);
  return {
    enabled,
    confirmed,
    confirm: ctx?.confirm ?? noop,
    /** Loja liberada para efeitos de abertura: opção desligada ou cliente respondeu "Sim". */
    storeUnlocked: settingsKnown && (!enabled || confirmed),
  };
}
