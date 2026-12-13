import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { useStoreSettings } from "@/hooks/useStoreSettings";
import { useAgeGate } from "@/contexts/AgeGateContext";

/** Para onde vai quem responde "Não". `replace` não deixa o botão Voltar trazer de volta à loja. */
export const AGE_GATE_EXIT_URL = "https://www.google.com";

/**
 * Loja com produtos para maiores de 18 anos (opção do admin, desligada por padrão).
 * Ligada, pergunta a idade toda vez que a loja é aberta ou recarregada. "Sim" libera; "Não" sai para o
 * Google. Nada é salvo no navegador (a resposta fica só no AgeGateProvider): quem apertar "Não" por
 * engano vê a pergunta de novo ao abrir a loja outra vez.
 */
export function AgeGateModal() {
  const { data: settings } = useStoreSettings();
  const { confirmed, confirm } = useAgeGate();
  const blocking = !!settings?.ageVerificationEnabled && !confirmed;

  useEffect(() => {
    if (!blocking) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [blocking]);

  if (!blocking) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="age-gate-title"
      className="fixed inset-0 z-[1000] flex items-center justify-center bg-background/95 p-4 backdrop-blur-md"
    >
      <div className="w-full max-w-sm rounded-2xl border bg-card p-6 text-center shadow-xl">
        <h2 id="age-gate-title" className="text-xl font-bold">
          Você tem 18 anos ou mais?
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">
          {settings?.storeName ? `${settings.storeName} vende` : "Esta loja vende"} produtos
          para maiores de 18 anos.
        </p>
        <div className="mt-6 grid grid-cols-2 gap-3">
          <Button
            variant="outline"
            className="h-11"
            onClick={() => window.location.replace(AGE_GATE_EXIT_URL)}
          >
            Não
          </Button>
          <Button className="h-11" onClick={confirm}>
            Sim
          </Button>
        </div>
      </div>
    </div>
  );
}
