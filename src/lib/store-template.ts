import { useStoreSettings } from "@/hooks/useStoreSettings";

/**
 * Template "Impacto": títulos grandes em faixas na cor da loja, cantos retos e preços em destaque.
 *
 * Como não mexer nos outros templates: o layout marca a página com `data-template="impacto"` e
 * as telas compartilhadas (sacola, checkout, modais, página do produto) recebem classes com o
 * variante `impact:` do Tailwind, que só valem com essa marca. Nas outras lojas elas não fazem nada.
 */
export const IMPACT_TEMPLATE_ID = "impacto";

export const isImpactTemplate = (templateId?: string | null) => templateId === IMPACT_TEMPLATE_ID;

export const useIsImpactTemplate = () => {
  const { data: settings } = useStoreSettings();
  return isImpactTemplate(settings?.templateId);
};

const IMPACT_FONT_LINK_ID = "impact-template-font";
const IMPACT_FONT_HREF = "https://fonts.googleapis.com/css2?family=Anton&display=swap";

/** Marca a página com o template e carrega a fonte Anton só para o Impacto (as outras lojas não baixam). */
export const applyStoreTemplate = (templateId?: string | null, doc: Document = document) => {
  const root = doc.documentElement;

  if (templateId) {
    root.dataset.template = templateId;
  } else {
    delete root.dataset.template;
  }

  if (isImpactTemplate(templateId) && !doc.getElementById(IMPACT_FONT_LINK_ID)) {
    const link = doc.createElement("link");
    link.id = IMPACT_FONT_LINK_ID;
    link.rel = "stylesheet";
    link.href = IMPACT_FONT_HREF;
    doc.head.appendChild(link);
  }
};
