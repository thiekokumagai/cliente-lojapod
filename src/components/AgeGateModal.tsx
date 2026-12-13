import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { useStoreSettings } from "@/hooks/useStoreSettings";
import { useAgeGate } from "@/contexts/AgeGateContext";

type Step = "ask" | "denied";

/**
 * Loja com produtos para maiores de 18 anos (opção do admin, desligada por padrão).
 * Ligada, pergunta a idade toda vez que a loja é aberta ou recarregada. A resposta fica só na
 * memória da página (AgeGateProvider), de propósito: quem apertar "Não" por engano não fica preso fora da loja.
 */
export function AgeGateModal() {
  const { data: settings } = useStoreSettings();
  const { confirmed, confirm } = useAgeGate();
  const [step, setStep] = useState<Step>("ask");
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
        {step === "ask" ? (
          <>
            <h2 id="age-gate-title" className="text-xl font-bold">
              Você tem 18 anos ou mais?
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              {settings?.storeName ? `${settings.storeName} vende` : "Esta loja vende"} produtos
              para maiores de 18 anos.
            </p>
            <div className="mt-6 grid grid-cols-2 gap-3">
              <Button variant="outline" className="h-11" onClick={() => setStep("denied")}>
                Não
              </Button>
              <Button className="h-11" onClick={confirm}>
                Sim
              </Button>
            </div>
          </>
        ) : (
          <>
            <h2 id="age-gate-title" className="text-xl font-bold">
              Acesso não permitido
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Esta loja é só para maiores de 18 anos.
            </p>
            <Button variant="outline" className="mt-6 h-11 w-full" onClick={() => setStep("ask")}>
              Voltar e responder de novo
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
