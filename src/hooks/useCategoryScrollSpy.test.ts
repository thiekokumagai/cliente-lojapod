import { describe, expect, it } from "vitest";
import { isCategoryScrollSpyTemplate, pickActiveCategory } from "./useCategoryScrollSpy";

describe("pickActiveCategory (menu que acompanha a rolagem)", () => {
  const OFFSET = 120; // barra de horário + barra de categorias

  it("antes do primeiro grupo (banner/destaques) nenhuma categoria fica ativa", () => {
    expect(pickActiveCategory([{ key: "a", top: 300 }, { key: "b", top: 900 }], OFFSET)).toBeNull();
  });

  it("ativa o último grupo cujo topo já chegou logo abaixo das barras fixas", () => {
    const groups = [
      { key: "lanches", top: -400 },
      { key: "bebidas", top: 100 },
      { key: "doces", top: 500 },
    ];
    expect(pickActiveCategory(groups, OFFSET)).toBe("bebidas");
  });

  it("grupo exatamente na linha (após rolar pelo toque) já conta como ativo", () => {
    expect(pickActiveCategory([{ key: "a", top: -50 }, { key: "b", top: 120.6 }], OFFSET)).toBe("b");
  });

  it("lista vazia não ativa nada", () => {
    expect(pickActiveCategory([], OFFSET)).toBeNull();
  });
});

describe("isCategoryScrollSpyTemplate", () => {
  it("vale para Menu Express e Clássico (inclusive sem tema definido), não para Urban/Podify", () => {
    expect(isCategoryScrollSpyTemplate("menu-express")).toBe(true);
    expect(isCategoryScrollSpyTemplate("classic")).toBe(true);
    expect(isCategoryScrollSpyTemplate(undefined)).toBe(true);
    expect(isCategoryScrollSpyTemplate("urban")).toBe(false);
    expect(isCategoryScrollSpyTemplate("podify")).toBe(false);
  });
});
