import { describe, expect, it } from "vitest";
import source from "./StoreChromeLayout.tsx?raw";

/**
 * Garante que os enfeites do Tema sazonal estão montados no layout da loja. Já aconteceu de um
 * componente ser importado e não renderizado (o efeito de abertura não aparecia no Pode Mais).
 */
describe("StoreChromeLayout monta os enfeites do Tema sazonal", () => {
  it.each(["SeasonalLights", "SeasonalTopBanner", "SeasonalOpeningEffect", "SeasonalSnow"])("renderiza <%s />", (name) => {
    expect(source).toMatch(new RegExp(`<${name}\\s*/>`));
  });
});
