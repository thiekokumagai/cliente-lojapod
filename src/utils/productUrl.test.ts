import { describe, expect, it } from "vitest";
import { getProductPath, slugifyProductName } from "./productUrl";

describe("link amigável do produto", () => {
  it("tira acentos e símbolos do nome", () => {
    expect(slugifyProductName("Pão de Queijo 500g")).toBe("pao-de-queijo-500g");
    expect(slugifyProductName("  Ignite V80 — Uva/Menta!! ")).toBe("ignite-v80-uva-menta");
  });

  it("monta /produto/<nome>/<id>, mantendo o id para a busca", () => {
    expect(getProductPath({ id: "3f9a2c", name: "Ignite V80 Uva" })).toBe("/produto/ignite-v80-uva/3f9a2c");
  });

  it("sem nome aproveitável, usa o link antigo só com o id", () => {
    expect(getProductPath({ id: "3f9a2c", name: "" })).toBe("/produto/3f9a2c");
    expect(getProductPath({ id: "3f9a2c", name: "!!!" })).toBe("/produto/3f9a2c");
  });

  it("limita nomes muito longos sem deixar hífen no fim", () => {
    const slug = slugifyProductName(`${"a".repeat(79)} b`);
    expect(slug.length).toBeLessThanOrEqual(80);
    expect(slug.endsWith("-")).toBe(false);
  });
});
