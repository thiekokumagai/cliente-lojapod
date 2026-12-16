import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { formatServesLabel } from "@/utils/business-type";
import ServesIndicator from "@/components/product/ServesIndicator";

describe("formatServesLabel com texto livre (servesLabel)", () => {
  it("faixa, até N e número único", () => {
    expect(formatServesLabel(null, "6 a 8")).toBe("Serve 6 a 8 pessoas");
    expect(formatServesLabel(null, "10 a 12")).toBe("Serve 10 a 12 pessoas");
    expect(formatServesLabel(null, "até 12")).toBe("Serve até 12 pessoas");
    expect(formatServesLabel(null, "8")).toBe("Serve 8 pessoas");
    expect(formatServesLabel(null, "1")).toBe("Serve 1 pessoa");
  });

  it("não repete 'Serve' nem 'pessoas' que a loja já escreveu", () => {
    expect(formatServesLabel(null, "Serve 6 a 8 pessoas")).toBe("Serve 6 a 8 pessoas");
    expect(formatServesLabel(null, "  6  a 8 ")).toBe("Serve 6 a 8 pessoas");
  });

  it("o texto tem prioridade sobre o número antigo", () => {
    expect(formatServesLabel(4, "6 a 8")).toBe("Serve 6 a 8 pessoas");
  });

  it("produto antigo só com servesCount continua igual", () => {
    expect(formatServesLabel(4, null)).toBe("Serve 4 pessoas");
    expect(formatServesLabel(4, "   ")).toBe("Serve 4 pessoas");
  });

  it("vazio não mostra nada", () => {
    expect(formatServesLabel(null, null)).toBeNull();
    expect(formatServesLabel(undefined, "")).toBeNull();
  });
});

describe("ServesIndicator com servesLabel", () => {
  it("mostra a faixa no card", () => {
    render(<ServesIndicator servesCount={null} servesLabel="6 a 8" />);
    expect(screen.getByText("Serve 6 a 8 pessoas")).toBeInTheDocument();
    expect(screen.getByTestId("serves-icon-multiple")).toBeInTheDocument();
  });

  it("nunca interpreta o texto como HTML", () => {
    const { container } = render(
      <ServesIndicator servesLabel={'<img src=x onerror="alert(1)">'} />,
    );
    expect(container.querySelector("img")).toBeNull();
    expect(container.textContent).toContain("<img");
  });

  it("vazio não renderiza nada", () => {
    const { container } = render(<ServesIndicator servesCount={null} servesLabel="" />);
    expect(container).toBeEmptyDOMElement();
  });
});
