/**
 * O efeito de abertura aparece uma vez a cada vez que a loja é aberta ou recarregada. Ao navegar entre
 * as telas da loja (sem recarregar) ele não se repete. O marcador vive só na memória da página: uma
 * recarga, aba nova ou volta à loja zera e o efeito aparece de novo.
 */
let shownInThisPageLoad = false;

export const hasShownOpeningEffect = () => shownInThisPageLoad;

export function markOpeningEffectShown() {
  shownInThisPageLoad = true;
}

/** Só para testes: simula uma nova abertura da loja. */
export function resetOpeningEffectState() {
  shownInThisPageLoad = false;
}
