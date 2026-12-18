/**
 * Só em desenvolvimento (npm run dev): abrir a loja com ?template=impacto (ou classic, urban,
 * menu-express) mostra outro template sem mudar nada no banco. Vale até fechar a aba;
 * ?template= (vazio) volta ao template salvo no admin. No build de produção isto não existe.
 */
const STORAGE_KEY = "dev_template_preview";

export const getDevTemplatePreview = (): string | null => {
  if (!import.meta.env.DEV || typeof window === "undefined") return null;
  try {
    const fromUrl = new URLSearchParams(window.location.search).get("template");
    if (fromUrl !== null) {
      if (fromUrl) sessionStorage.setItem(STORAGE_KEY, fromUrl);
      else sessionStorage.removeItem(STORAGE_KEY);
    }
    return sessionStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
};

export const withDevTemplatePreview = <T extends { templateId?: string }>(settings: T): T => {
  const preview = getDevTemplatePreview();
  return preview ? { ...settings, templateId: preview } : settings;
};
