import { useCart } from "@/contexts/CartContext";
import { useStoreSettings } from "@/hooks/useStoreSettings";

/**
 * Menu "scroll-spy" dos temas Menu Express e Clássico: a barra de categorias acompanha a
 * rolagem e o toque numa categoria rola até ela (em vez de filtrar). O Urban/Podify tem
 * barra lateral própria e fica de fora.
 *
 * Só liga quando o admin configurou a ordenação padrão "Categoria" e a lista está
 * agrupada por categoria (sem busca, filtro de categoria ou de nicotina). Se o cliente
 * trocar a ordenação no select, volta o comportamento antigo (toque filtra).
 */
export const CATEGORY_GROUP_ATTR = "data-category-group";
/** Marca os cabeçalhos fixos do tema Clássico (um para celular, outro para computador). */
export const SITE_HEADER_ATTR = "data-site-header";

/** Temas com a CategoriesSection na vitrine (o Index trata qualquer outro como Clássico). */
export const isCategoryScrollSpyTemplate = (templateId?: string | null): boolean =>
  templateId !== "urban" && templateId !== "podify";

export const useCategoryScrollSpyEnabled = (): boolean => {
  const { sortOption, selectedCategory, searchTerm, selectedNicotineStrength } = useCart();
  const { data: settings } = useStoreSettings();

  return (
    !!settings &&
    isCategoryScrollSpyTemplate(settings.templateId) &&
    settings?.defaultProductSort === "category" &&
    sortOption === "category" &&
    !selectedCategory &&
    !searchTerm.trim() &&
    !selectedNicotineStrength
  );
};

/**
 * Categoria ativa = último grupo cujo topo já passou da linha logo abaixo das barras fixas.
 * Antes do primeiro grupo (banner, destaques) nenhuma fica ativa.
 */
export const pickActiveCategory = (
  groups: ReadonlyArray<{ key: string; top: number }>,
  offset: number,
): string | null => {
  let active: string | null = null;
  for (const group of groups) {
    if (group.top - offset <= 1) active = group.key;
    else break;
  }
  return active;
};

/** Altura das barras fixas do Menu Express (horário + categorias). */
export const getMenuExpressStickyOffset = (categoriesBar: HTMLElement | null): number =>
  (categoriesBar?.offsetHeight ?? 0) +
  ((document.querySelector("[data-store-hours-bar]") as HTMLElement | null)?.offsetHeight ?? 0);

/** Altura do cabeçalho fixo visível do Clássico (o outro fica em display:none, altura 0). */
export const getSiteHeaderHeight = (): number =>
  Array.from(document.querySelectorAll<HTMLElement>(`[${SITE_HEADER_ATTR}]`)).reduce(
    (max, el) => Math.max(max, el.offsetHeight),
    0,
  );

export const findCategoryGroupElement = (key: string): HTMLElement | null =>
  Array.from(document.querySelectorAll<HTMLElement>(`[${CATEGORY_GROUP_ATTR}]`)).find(
    (el) => el.getAttribute(CATEGORY_GROUP_ATTR) === key,
  ) ?? null;
