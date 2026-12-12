/**
 * Link amigável do produto: `/produto/<nome-do-produto>/<id>`.
 * O nome é só enfeite para quem lê e compartilha; a busca continua pelo id, então renomear
 * o produto não quebra links antigos, e `/produto/<id>` também continua abrindo.
 */
const MAX_SLUG_LENGTH = 80;

export const slugifyProductName = (name?: string | null): string =>
  (name ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, MAX_SLUG_LENGTH)
    .replace(/-+$/g, "");

export const getProductPath = (product: { id: string; name?: string | null }): string => {
  const slug = slugifyProductName(product.name);
  return slug ? `/produto/${slug}/${product.id}` : `/produto/${product.id}`;
};
