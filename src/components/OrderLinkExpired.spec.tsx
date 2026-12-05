import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { OrderLinkExpired } from "./OrderLinkExpired";
import { expiredOrderNumber, isOrderLinkExpiredError } from "@/utils/order-link";

vi.mock("@/hooks/useStoreSettings", () => ({
  useStoreSettings: () => ({ data: { storeName: "Loja", phone: "(67) 99999-0000" } }),
}));

describe("link do pedido expirado (24 h)", () => {
  it("reconhece o 410 da API e o número do pedido", () => {
    const err = Object.assign(new Error("expirou"), { status: 410, code: "ORDER_LINK_EXPIRED", orderNumber: 1234 });
    expect(isOrderLinkExpiredError(err)).toBe(true);
    expect(expiredOrderNumber(err)).toBe(1234);
    expect(isOrderLinkExpiredError(Object.assign(new Error("x"), { status: 404 }))).toBe(false);
  });

  it("mostra só o número do pedido e o atalho para falar com a loja", () => {
    render(<OrderLinkExpired orderNumber={1234} />);
    expect(screen.getByText("Este link expirou")).toBeTruthy();
    expect(screen.getByText(/pedido #1234/)).toBeTruthy();
    const link = screen.getByRole("link", { name: /Falar com a loja/ }) as HTMLAnchorElement;
    expect(link.href).toContain("wa.me/");
    expect(decodeURIComponent(link.href)).toContain("pedido #1234");
  });
});
