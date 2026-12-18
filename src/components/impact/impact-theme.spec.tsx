import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import SiteHeader from "@/components/SiteHeader";
import CategoriesMenu from "@/components/CategoriesMenu";
import MobileBottomNav from "@/components/MobileBottomNav";
import SiteFooter from "@/components/SiteFooter";
import HeroBanner from "@/components/HeroBanner";
import ProductCard from "@/components/ProductCard";
import CategoriesSection from "@/components/CategoriesSection";

let mockSettings: Record<string, unknown> = {};
let mockCart = {
  items: [],
  addToCart: vi.fn(),
  updateQuantity: vi.fn(),
  removeFromCart: vi.fn(),
  totalItems: 2,
  totalPrice: 99.9,
  setIsCartOpen: vi.fn(),
  searchTerm: "",
  setSearchTerm: vi.fn(),
  selectedCategory: "Pods",
  setSelectedCategory: vi.fn(),
  selectedNicotineStrength: null,
  selectedVariationFilters: [],
  setSelectedNicotineStrength: vi.fn(),
};
let mockStatus = {
  isOpen: true,
  nextOpenDateStr: "Amanhã às 10:00",
  closingTimeStr: "22:00",
  businessHours: [],
  todayRules: [{ open: "09:00", close: "22:00" }],
  todayWeekdayName: "Segunda-feira",
};

vi.mock("@/hooks/useStoreSettings", () => ({
  useStoreSettings: () => ({ data: mockSettings, isLoading: false }),
}));

vi.mock("@/contexts/CartContext", () => ({
  useCart: () => mockCart,
}));

vi.mock("@/hooks/useBusinessStatus", () => ({
  useBusinessStatus: () => mockStatus,
  getTodayWeekdayName: () => "Segunda-feira",
}));

vi.mock("@/hooks/useProducts", () => ({
  useCategories: () => ({
    data: [
      { id: "c1", nome: "Pods", imagem: "" },
      { id: "c2", nome: "Juices", imagem: "" },
    ],
  }),
}));

vi.mock("@/components/ui/carousel", () => ({
  Carousel: ({ children, className }: { children: React.ReactNode; className?: string }) => (
    <div data-testid="carousel" className={className}>{children}</div>
  ),
  CarouselContent: ({ children, className }: { children: React.ReactNode; className?: string }) => (
    <div className={className}>{children}</div>
  ),
  CarouselItem: ({ children, className }: { children: React.ReactNode; className?: string }) => (
    <div className={className}>{children}</div>
  ),
  CarouselPrevious: ({ className }: { className?: string }) => (
    <button type="button" aria-label="Anterior" className={className} />
  ),
  CarouselNext: ({ className }: { className?: string }) => (
    <button type="button" aria-label="Próximo" className={className} />
  ),
}));

vi.mock("embla-carousel-autoplay", () => ({
  default: () => ({ stop: vi.fn(), reset: vi.fn() }),
}));

vi.mock("@/components/seasonal/LogoWithHat", () => ({
  LogoWithHat: ({ children, className }: { children: React.ReactNode; className?: string }) => (
    <span data-testid="logo-with-hat" className={className}>{children}</span>
  ),
}));

vi.mock("@/components/SearchFilterButton", () => ({
  default: () => null,
}));

vi.mock("@/hooks/use-mobile", () => ({
  useIsMobile: () => false,
}));

beforeEach(() => {
  mockSettings = {
    storeName: "Loja Exemplo",
    templateId: "impacto",
    logoUrl: "/logo.png",
    instagram: "lojaexemplo",
    city: "Campo Grande",
    state: "MS",
    pixEnabled: true,
    payOnDeliveryCash: true,
    bannerUrls: ["/b1.jpg", "/b2.jpg"],
    paymentGateways: {},
  };
  mockCart = {
    ...mockCart,
    totalItems: 2,
    totalPrice: 99.9,
    searchTerm: "",
  };
  mockStatus = {
    ...mockStatus,
    isOpen: true,
    closingTimeStr: "22:00",
  };
});

afterEach(() => {
  cleanup();
});

describe("Tema Impacto: alinhamento ao Pode Mais", () => {
  it("SiteHeader no Impacto usa pílula de status sem faixa cheia verde, busca única e botão Sacola", () => {
    const { container } = render(
      <MemoryRouter>
        <SiteHeader />
      </MemoryRouter>,
    );

    expect(container.querySelector(".bg-green-600")).toBeNull();
    expect(screen.getAllByText(/Aberto até 22:00/i).length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByLabelText("Abrir sacola, 2 itens").length).toBe(2);
    expect(container.querySelectorAll('input[type="search"]').length).toBe(2);
    expect(screen.queryByPlaceholderText(/pods, juices/i)).not.toBeInTheDocument();
  });

  it("SiteHeader no Clássico mantém a faixa cheia verde de loja aberta", () => {
    mockSettings.templateId = "classic";
    const { container } = render(
      <MemoryRouter>
        <SiteHeader />
      </MemoryRouter>,
    );

    expect(container.querySelector(".bg-green-600")).not.toBeNull();
    expect(screen.getByText(/Loja aberta!/i)).toBeInTheDocument();
  });

  it("HeroBanner no Impacto exibe indicadores de slide e container max-w-7xl", () => {
    const { container } = render(<HeroBanner />);
    expect(container.querySelector(".max-w-7xl")).not.toBeNull();
    expect(screen.getByRole("button", { name: "Ir para o banner 1" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Ir para o banner 2" })).toBeInTheDocument();
  });

  it("HeroBanner no Clássico não exibe indicadores de slide", () => {
    mockSettings.templateId = "classic";
    render(<HeroBanner />);
    expect(screen.queryByRole("button", { name: "Ir para o banner 1" })).not.toBeInTheDocument();
  });

  it("CategoriesMenu no Impacto usa divisor entre itens e mantém as categorias", () => {
    const { container } = render(
      <MemoryRouter>
        <CategoriesMenu open onClose={vi.fn()} />
      </MemoryRouter>,
    );
    expect(container.querySelector(".divide-y")).not.toBeNull();
    expect(screen.getAllByText("Pods").length).toBeGreaterThanOrEqual(1);
  });

  it("MobileBottomNav no Impacto usa barra flutuante escura (bg-ink)", () => {
    const { container } = render(
      <MemoryRouter>
        <MobileBottomNav />
      </MemoryRouter>,
    );
    expect(container.querySelector(".bg-ink")).not.toBeNull();
    expect(screen.getByText("Ver sacola")).toBeInTheDocument();
  });

  it("SiteFooter no Impacto usa fundo escuro (bg-ink) e placa branca para logo", () => {
    const { container } = render(
      <MemoryRouter>
        <SiteFooter />
      </MemoryRouter>,
    );
    const footer = container.querySelector("footer");
    expect(footer?.className).toContain("bg-ink");
    expect(screen.getByText("Formas de pagamento")).toBeInTheDocument();
    expect(screen.getByText("@lojaexemplo")).toBeInTheDocument();
    expect(screen.getByText("Pix")).toBeInTheDocument();
    expect(screen.getByText("Dinheiro")).toBeInTheDocument();
    expect(screen.queryByText("💵")).not.toBeInTheDocument();
  });
  it("ProductCard no Impacto usa chips retangulares, preço sem style inline e botão COMPRAR em primary", () => {
    const product = {
      id: "p1",
      name: "Pod Teste",
      category: "NicSalt",
      price: 75,
      stock: 5,
      image: "/p.jpg",
      variationGroups: [
        {
          name: "NICOTINA",
          options: [
            { label: "35mg", available: true },
            { label: "50mg", available: true },
          ],
        },
      ],
    } as never;

    render(
      <MemoryRouter>
        <ProductCard product={product} />
      </MemoryRouter>,
    );

    const chip = screen.getByText("35mg");
    expect(chip.className).toContain("impact:rounded-[3px]");
    expect(chip.className).toContain("impact:font-bold");

    const price = screen.getByText("R$75,00");
    expect(price.className).toContain("impact:text-foreground");
    expect(price.getAttribute("style")).toBeNull();

    const cat = screen.getByText("NicSalt");
    expect(cat.className).toContain("impact:text-primary");
    expect(cat.className).toContain("impact:tracking-[0.14em]");

    const buyBtn = screen.getByRole("button", { name: /Comprar/i });
    expect(buyBtn.className).toContain("bg-primary");
    expect(buyBtn).not.toBeDisabled();
  });

  it("ProductCard no Clássico mantém style inline de cor no preço e chips rounded-full", () => {
    mockSettings.templateId = "classic";
    const product = {
      id: "p1",
      name: "Pod Teste",
      category: "NicSalt",
      price: 75,
      stock: 5,
      image: "/p.jpg",
      variationGroups: [
        { name: "NICOTINA", options: [{ label: "35mg", available: true }] },
      ],
    } as never;

    render(
      <MemoryRouter>
        <ProductCard product={product} />
      </MemoryRouter>,
    );

    expect(screen.getByText("35mg").className).toContain("rounded-full");
    expect(screen.getByText("R$75,00").className.split(" ")).not.toContain("text-foreground");
  });
  it("SiteHeader no Impacto limita altura da logo (inclusive no LogoWithHat) e largura no mobile com filtros", () => {
    mockSettings.searchFilters = [{ id: "f1", name: "Marca", items: [{ label: "Ignite" }] }];
    const { container } = render(
      <MemoryRouter>
        <SiteHeader />
      </MemoryRouter>,
    );

    const wrappers = screen.getAllByTestId("logo-with-hat");
    expect(wrappers[0].className).toContain("h-full");
    expect(wrappers[0].className).toContain("max-h-12");
    expect(wrappers[1].className).toContain("h-full");
    expect(wrappers[1].className).toContain("max-h-14");

    const imgs = container.querySelectorAll('img[alt="Loja Exemplo"]');
    expect(imgs[0].className).toContain("max-h-12");
    expect(imgs[1].className).toContain("max-h-14");

    const mobileLink = imgs[0].closest("a");
    expect(mobileLink?.className).toContain("max-w-[148px]");
  });

  it("CategoriesSection no Impacto coloca setas na faixa e cards quadrados sem afetar o Clássico", () => {
    const { container } = render(
      <MemoryRouter>
        <CategoriesSection />
      </MemoryRouter>,
    );

    expect(screen.getByRole("button", { name: "Ver categorias anteriores" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Ver próximas categorias" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Limpar filtro" })).toBeInTheDocument();
    expect(container.querySelector(".rail")).not.toBeNull();
    expect(screen.getByRole("button", { name: "Pods" })).toHaveAttribute("aria-pressed", "true");

    cleanup();
    mockSettings.templateId = "classic";
    const classic = render(
      <MemoryRouter>
        <CategoriesSection />
      </MemoryRouter>,
    );
    expect(classic.container.querySelector(".rail")).toBeNull();
    expect(classic.container.querySelector(".font-impact")).toBeNull();
  });
});
