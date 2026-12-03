import { describe, expect, it, vi } from "vitest";
import type { OrderBumpSuggestion } from "@/services/order-bumps";
import {
  addChosenOffersToCart,
  buildBumpLines,
  canIncrease,
  chosenOffers,
  decrease,
  groupOrderBumpsByTitle,
  increase,
  offersForProductScreen,
  pruneSelection,
  selectedCount,
  selectionTotal,
  stockLeft,
  type BumpLine,
} from "./order-bump-selection";

const offer = (id: string, price: number, extra: Record<string, unknown> = {}): OrderBumpSuggestion =>
  ({
    bumpId: `bump-${id}`,
    sectionTitle: "Leve junto uma Bebida",
    product: {
      id,
      title: `Bebida ${id}`,
      price,
      originalPrice: price + 2,
      hasDiscount: true,
      imageUrl: null,
      description: "Lata 310ml",
      totalStock: 20,
      hasVariations: false,
      items: [{ id: `i-${id}`, stock: 20 }],
      ...extra,
    },
  }) as OrderBumpSuggestion;

/** Linha única de uma oferta sem variação. */
const line = (o: OrderBumpSuggestion): BumpLine => buildBumpLines([o])[0];

const nic = (id: string, value: string) => ({ option: { id, value, variation: { id: "v-nic", title: "Nicotina" } } });

// Juice com Nicotina 35mg (4 un.) e 50mg (2 un.)
const juice = offer("juice", 80, {
  title: "BLVK Mint 30ml",
  totalStock: 6,
  hasVariations: true,
  items: [
    { id: "i35", stock: 4, options: [nic("o35", "35mg")] },
    { id: "i50", stock: 2, options: [nic("o50", "50mg")] },
  ],
});

describe("order-bump-selection: seleção dentro da tela do produto", () => {
  const coca = line(offer("coca", 7));
  const fanta = line(offer("fanta", 6.5));

  describe("sem limite fixo no grupo (livre até o estoque)", () => {
    it("permite somar além de 10 unidades respeitando o estoque de cada produto", () => {
      let sel = {};
      for (let i = 0; i < 15; i++) sel = increase(sel, coca);
      expect(selectedCount(sel)).toBe(15);
      expect(canIncrease(sel, coca)).toBe(true);

      for (let i = 0; i < 5; i++) sel = increase(sel, coca);
      expect(selectedCount(sel)).toBe(20); // totalStock de coca é 20
      expect(canIncrease(sel, coca)).toBe(false); // atingiu o estoque de coca

      // fanta ainda tem estoque e pode ser adicionada
      expect(canIncrease(sel, fanta)).toBe(true);
      sel = increase(sel, fanta);
      expect(selectedCount(sel)).toBe(21);
    });

    it("tirar uma unidade libera para adicionar de novo", () => {
      let sel = {};
      for (let i = 0; i < 20; i++) sel = increase(sel, coca);
      expect(canIncrease(sel, coca)).toBe(false);
      sel = decrease(sel, coca.key);
      expect(selectedCount(sel)).toBe(19);
      expect(canIncrease(sel, coca)).toBe(true);
    });
  });

  describe("estoque", () => {
    it("não deixa escolher mais do que o estoque", () => {
      const raro = line(offer("raro", 7, { totalStock: 2 }));
      let sel = {};
      sel = increase(sel, raro);
      sel = increase(sel, raro);
      sel = increase(sel, raro);
      expect(sel).toEqual({ "bump-raro": 2 });
    });

    it("desconta o que já está no carrinho", () => {
      const raro = line(offer("raro", 7, { totalStock: 3 }));
      expect(stockLeft(raro, 2)).toBe(1);
      expect(stockLeft(raro, 5)).toBe(0);
      let sel = {};
      sel = increase(sel, raro, 2);
      sel = increase(sel, raro, 2);
      expect(sel).toEqual({ "bump-raro": 1 });
    });
  });

  describe("o + só guarda a escolha", () => {
    it("increase e decrease devolvem um novo objeto e nunca mexem no carrinho", () => {
      const original = {};
      const next = increase(original, coca);
      expect(next).toEqual({ "bump-coca": 1 });
      expect(original).toEqual({});
    });

    it("decrease até zero remove a oferta da escolha; abaixo de zero não faz nada", () => {
      expect(decrease({ "bump-coca": 1 }, "bump-coca")).toEqual({});
      expect(decrease({}, "bump-coca")).toEqual({});
    });
  });

  describe("total do botão Adicionar", () => {
    it("soma preço da oferta × quantidade de cada oferta escolhida", () => {
      const sel = { "bump-coca": 2, "bump-fanta": 1 };
      expect(selectionTotal(sel, [coca, fanta])).toBe(20.5); // 2×7 + 6,5
    });

    it("sem escolha: zero", () => {
      expect(selectionTotal({}, [coca, fanta])).toBe(0);
    });

    it("ignora oferta que saiu da lista", () => {
      expect(selectionTotal({ "bump-coca": 1, "bump-sumiu": 3 }, [coca])).toBe(7);
    });

    it("arredonda centavos", () => {
      expect(selectionTotal({ "bump-a": 3 }, [line(offer("a", 0.1))])).toBe(0.3);
    });
  });

  describe("quais ofertas aparecem", () => {
    it("sem estoque some; variação sem opção com estoque some", () => {
      const semOpcao = offer("tam", 5, { hasVariations: true });
      const semEstoque = offer("zero", 5, { totalStock: 0 });
      expect(
        offersForProductScreen([coca.offer, semOpcao, semEstoque, fanta.offer]).map((o) => o.product.id),
      ).toEqual(["coca", "fanta"]);
    });

    it("oferta com variação aparece uma vez por opção com estoque (ex.: nicotina)", () => {
      const lines = buildBumpLines([coca.offer, juice]);
      expect(lines.map((l) => [l.key, l.variation, l.stock])).toEqual([
        ["bump-coca", undefined, 20],
        ["bump-juice::35mg", "35mg", 4],
        ["bump-juice::50mg", "50mg", 2],
      ]);
    });

    it("variação com mais de um grupo segue a ordem das variações do produto", () => {
      const camiseta = offer("camiseta", 50, {
        hasVariations: true,
        variations: [{ variation: { id: "v-size" } }, { variation: { id: "v-color" } }],
        items: [
          {
            id: "c1",
            stock: 1,
            options: [
              { option: { id: "az", value: "Azul", variation: { id: "v-color", title: "Cor" } } },
              { option: { id: "p", value: "P", variation: { id: "v-size", title: "Tamanho" } } },
            ],
          },
        ],
      });
      expect(buildBumpLines([camiseta])[0].variation).toBe("P / Azul");
    });
  });

  describe("pruneSelection", () => {
    it("tira da escolha o que não está mais na lista (trocou de produto)", () => {
      expect(pruneSelection({ "bump-coca": 2, "bump-velha": 1 }, [coca])).toEqual({ "bump-coca": 2 });
    });

    it("sem mudança devolve o mesmo objeto (evita re-render)", () => {
      const sel = { "bump-coca": 2 };
      expect(pruneSelection(sel, [coca, fanta])).toBe(sel);
    });
  });

  describe("addChosenOffersToCart: o Adicionar põe cada oferta no carrinho como linha própria", () => {
    it("manda produto, isOrderBump e orderBumpId, com o preço da OFERTA", () => {
      const addToCart = vi.fn();
      const updateQuantity = vi.fn();
      addChosenOffersToCart(chosenOffers({ "bump-coca": 1 }, [coca, fanta]), addToCart, updateQuantity);

      expect(addToCart).toHaveBeenCalledTimes(1);
      const arg = addToCart.mock.calls[0][0];
      expect(arg.isOrderBump).toBe(true);
      expect(arg.orderBumpId).toBe("bump-coca");
      expect(arg.product.id).toBe("coca");
      expect(arg.product.price).toBe(7);
      expect(arg.selectedVariation).toBeUndefined();
      expect(updateQuantity).not.toHaveBeenCalled();
    });

    it("quantidade maior que 1 ajusta a linha DA OFERTA (não a linha normal)", () => {
      const addToCart = vi.fn();
      const updateQuantity = vi.fn();
      addChosenOffersToCart(chosenOffers({ "bump-coca": 3, "bump-fanta": 1 }, [coca, fanta]), addToCart, updateQuantity);

      expect(addToCart).toHaveBeenCalledTimes(2);
      expect(updateQuantity).toHaveBeenCalledTimes(1);
      expect(updateQuantity).toHaveBeenCalledWith("coca", 3, undefined, "bump-coca");
    });

    it("juice: entra com a nicotina escolhida e o estoque é por nicotina", () => {
      const [l35, l50] = buildBumpLines([juice]);
      let sel = {};
      sel = increase(sel, l50);
      sel = increase(sel, l50);
      expect(canIncrease(sel, l50)).toBe(false); // só 2 de 50mg
      sel = increase(sel, l35);
      expect(selectionTotal(sel, [l35, l50])).toBe(240);

      const addToCart = vi.fn();
      const updateQuantity = vi.fn();
      addChosenOffersToCart(chosenOffers(sel, [l35, l50]), addToCart, updateQuantity);
      expect(addToCart.mock.calls.map((c) => [c[0].selectedVariation, c[0].orderBumpId])).toEqual([
        ["35mg", "bump-juice"],
        ["50mg", "bump-juice"],
      ]);
      expect(updateQuantity).toHaveBeenCalledWith("juice", 2, "50mg", "bump-juice");
    });

    it("sem escolha não adiciona nada", () => {
      const addToCart = vi.fn();
      addChosenOffersToCart(chosenOffers({}, [coca]), addToCart, vi.fn());
      expect(addToCart).not.toHaveBeenCalled();
    });
  });

  describe("groupOrderBumpsByTitle", () => {
    it("agrupa ofertas por título normalizado preservando ordem da primeira aparição e fallback padrão", () => {
      const presunto = { ...offer("presunto", 6.5), sectionTitle: "Frios & Queijos" };
      const mussarela = { ...offer("mussarela", 8.5), sectionTitle: "  Frios & Queijos  " };
      const cocaBebida = { ...offer("coca-2l", 12), sectionTitle: "Leve junto uma Bebida" };
      const guaranazinho = { ...offer("guarana", 7), sectionTitle: "Leve junto uma Bebida" };
      const semTitulo = { ...offer("extra", 5), sectionTitle: "   " };

      const groups = groupOrderBumpsByTitle([presunto, cocaBebida, mussarela, semTitulo, guaranazinho]);

      expect(groups.map((g) => g.title)).toEqual(["Frios & Queijos", "Leve junto uma Bebida", "Peça também"]);
      expect(groups[0].offers.map((o) => o.product.id)).toEqual(["presunto", "mussarela"]);
      expect(groups[1].offers.map((o) => o.product.id)).toEqual(["coca-2l", "guarana"]);
      expect(groups[2].offers.map((o) => o.product.id)).toEqual(["extra"]);
    });

    it("retorna lista vazia quando não há ofertas", () => {
      expect(groupOrderBumpsByTitle([])).toEqual([]);
    });
  });
});

describe("order-bump-selection: oferta com montagem não entra direto pela tela do produto", () => {
  const burger = offer("burger", 90, { isCustomizable: true });
  const coca = offer("coca", 7);

  it("offersForProductScreen tira a oferta com montagem só em loja de comida", () => {
    expect(offersForProductScreen([burger, coca], "FOOD").map((o) => o.bumpId)).toEqual(["bump-coca"]);
    expect(offersForProductScreen([burger, coca], "ACAI").map((o) => o.bumpId)).toEqual(["bump-coca"]);
    expect(offersForProductScreen([burger, coca], "POD").map((o) => o.bumpId)).toEqual(["bump-burger", "bump-coca"]);
  });

  it("addChosenOffersToCart ignora oferta com montagem mesmo se escolhida, e põe a simples", () => {
    const lines = buildBumpLines([burger, coca]); // sem businessType: o burger vira linha
    const addToCart = vi.fn();
    addChosenOffersToCart(chosenOffers({ "bump-burger": 1, "bump-coca": 1 }, lines), addToCart, vi.fn(), "FOOD");
    expect(addToCart).toHaveBeenCalledTimes(1);
    expect(addToCart.mock.calls[0][0].orderBumpId).toBe("bump-coca");
    expect(addToCart.mock.calls[0][0].product.price).toBe(7);
  });
});
