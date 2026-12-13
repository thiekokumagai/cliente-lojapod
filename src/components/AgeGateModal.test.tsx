import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { AgeGateModal, AGE_GATE_EXIT_URL } from "./AgeGateModal";
import { AgeGateProvider } from "@/contexts/AgeGateContext";

const mockSettings = vi.fn();
vi.mock("@/hooks/useStoreSettings", () => ({
  useStoreSettings: () => ({ data: mockSettings() }),
}));

const replace = vi.fn();
const realLocation = window.location;
beforeEach(() => {
  replace.mockClear();
  Object.defineProperty(window, "location", {
    configurable: true,
    value: { ...realLocation, replace },
  });
});
afterEach(() => {
  Object.defineProperty(window, "location", { configurable: true, value: realLocation });
});

const renderGate = () =>
  render(
    <AgeGateProvider>
      <AgeGateModal />
    </AgeGateProvider>,
  );

const question = () => screen.queryByText("Você tem 18 anos ou mais?");

describe("AgeGateModal — loja com produtos para maiores de 18 anos", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    document.body.style.overflow = "";
  });

  it("desligado (padrão): não mostra nada nem trava a página", () => {
    mockSettings.mockReturnValue({ storeName: "Loja" });
    const { container } = renderGate();
    expect(container).toBeEmptyDOMElement();
    expect(document.body.style.overflow).toBe("");

    mockSettings.mockReturnValue({ storeName: "Loja", ageVerificationEnabled: false });
    renderGate();
    expect(question()).toBeNull();
  });

  it("ligado: pergunta e trava a loja por trás até confirmar", () => {
    mockSettings.mockReturnValue({ storeName: "Loja", ageVerificationEnabled: true });
    renderGate();
    expect(screen.getByRole("dialog")).toHaveAttribute("aria-modal", "true");
    expect(question()).toBeInTheDocument();
    expect(document.body.style.overflow).toBe("hidden");
  });

  it("Sim libera a loja e não salva a resposta no navegador", () => {
    mockSettings.mockReturnValue({ storeName: "Loja", ageVerificationEnabled: true });
    renderGate();
    fireEvent.click(screen.getByRole("button", { name: "Sim" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.body.style.overflow).toBe("");
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
    expect(document.cookie).toBe("");
  });

  it("Não manda para o Google (sem volta) e não salva nada no navegador", () => {
    mockSettings.mockReturnValue({ storeName: "Loja", ageVerificationEnabled: true });
    renderGate();
    fireEvent.click(screen.getByRole("button", { name: "Não" }));
    expect(AGE_GATE_EXIT_URL).toBe("https://www.google.com");
    expect(replace).toHaveBeenCalledWith("https://www.google.com");
    expect(screen.queryByText("Acesso não permitido")).toBeNull();
    expect(screen.queryByRole("button", { name: /Voltar e responder de novo/i })).toBeNull();
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
    expect(document.cookie).toBe("");
  });

  it("ao abrir de novo (remontar), pergunta outra vez", () => {
    mockSettings.mockReturnValue({ storeName: "Loja", ageVerificationEnabled: true });
    const first = renderGate();
    fireEvent.click(screen.getByRole("button", { name: "Sim" }));
    first.unmount();
    renderGate();
    expect(question()).toBeInTheDocument();
  });
});
