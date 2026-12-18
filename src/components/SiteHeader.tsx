import { useState } from "react";
import SearchFilterButton from "./SearchFilterButton";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Search, ShoppingBag, ShoppingCart, LayoutGrid, X, ChevronRight } from "lucide-react";

import { useCart } from "@/contexts/CartContext";
import CategoriesMenu from "@/components/CategoriesMenu";
import { useStoreSettings } from "@/hooks/useStoreSettings";
import { useBusinessStatus, type BusinessHourInterval, type BusinessHourRule } from "@/hooks/useBusinessStatus";
import { AlertCircle, Clock } from "lucide-react";
import { LogoWithHat } from "@/components/seasonal/LogoWithHat";
import { isImpactTemplate } from "@/lib/store-template";
import { cn } from "@/lib/utils";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const WEEKDAYS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];

interface ImpactSearchFieldProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  onClear: () => void;
  className?: string;
}

const ImpactSearchField = ({ value, onChange, onSubmit, onClear, className }: ImpactSearchFieldProps) => (
  <div
    className={cn(
      "flex h-11 items-center gap-2.5 rounded-md bg-muted px-3.5 ring-1 ring-inset ring-transparent transition-shadow focus-within:bg-background focus-within:ring-2 focus-within:ring-primary/40",
      className,
    )}
  >
    <Search className="h-[18px] w-[18px] shrink-0 text-muted-foreground" aria-hidden="true" />
    <input
      type="search"
      enterKeyHint="search"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      onKeyDown={(event) => {
        if (event.key === "Enter") onSubmit();
      }}
      placeholder="Faça sua busca"
      aria-label="Faça sua busca"
      className="h-full w-full min-w-0 bg-transparent text-base text-foreground placeholder:text-muted-foreground focus:outline-none md:text-sm [&::-webkit-search-cancel-button]:hidden"
    />
    {value.trim() && (
      <button
        type="button"
        onClick={onClear}
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        aria-label="Limpar busca"
      >
        <X className="h-4 w-4" />
      </button>
    )}
    <button type="button" onClick={onSubmit} className="sr-only" aria-label="Buscar">
      Buscar
    </button>
  </div>
);

const SiteHeader = () => {
  const [categoriesOpen, setCategoriesOpen] = useState(false);
  const [hoursModalOpen, setHoursModalOpen] = useState(false);
  const { totalItems, setIsCartOpen, searchTerm, setSearchTerm } = useCart();
  const { data: settings, isLoading } = useStoreSettings();
  const { isOpen, nextOpenDateStr, businessHours, closingTimeStr } = useBusinessStatus(settings?.businessHours);

  const location = useLocation();
  const navigate = useNavigate();

  const handleSearchChange = (value: string) => {
    setSearchTerm(value);
  };

  const handleSearchSubmit = () => {
    if (searchTerm.trim() !== "" && location.pathname !== "/") {
      window.scrollTo(0, 0);
      navigate("/");
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      handleSearchSubmit();
    }
  };

  const handleClearSearch = () => {
    setSearchTerm("");
  };

  const isImpact = isImpactTemplate(settings?.templateId);

  if (isImpact) {
    const searchProps = {
      value: searchTerm,
      onChange: handleSearchChange,
      onSubmit: handleSearchSubmit,
      onClear: handleClearSearch,
    };

    const statusText = isOpen
      ? closingTimeStr
        ? `Aberto até ${closingTimeStr}`
        : "Aberto agora"
      : nextOpenDateStr
        ? `Fechado · reabre ${nextOpenDateStr.toLowerCase()}`
        : "Fechado agora";

    const hasSearchFilters = (settings?.searchFilters ?? []).some(
      (g) => g?.name && Array.isArray(g.items) && g.items.some((i) => i?.label?.trim()),
    );

    const renderImpactLogo = (maxHeightClass: string) =>
      settings?.logoUrl ? (
        <LogoWithHat className={cn("h-full max-w-full items-center", maxHeightClass)}>
          <img
            src={settings.logoUrl}
            alt={settings?.storeName || ""}
            className={cn("h-full w-auto max-w-full object-contain", maxHeightClass)}
          />
        </LogoWithHat>
      ) : null;

    const impactCartButton = (className: string) => (
      <button
        type="button"
        onClick={() => setIsCartOpen(true)}
        aria-label={totalItems > 0 ? `Abrir sacola, ${totalItems} ${totalItems === 1 ? "item" : "itens"}` : "Abrir sacola"}
        className={cn(
          "relative flex items-center justify-center transition-colors [-webkit-tap-highlight-color:transparent]",
          className,
        )}
      >
        <ShoppingBag className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
        <span className="hidden text-sm font-extrabold uppercase tracking-wide lg:inline">Sacola</span>
        {totalItems > 0 && (
          <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-background px-1 text-[11px] font-black tabular-nums text-primary ring-2 ring-primary">
            {totalItems}
          </span>
        )}
      </button>
    );

    return (
      <>
        <div className="sticky top-0 z-40 w-full bg-background/95 shadow-[0_1px_0_rgb(0_0_0/0.08)] backdrop-blur-xl md:hidden">
          <div className="px-4 pb-3 pt-2.5">
            <div className="relative flex h-12 items-center justify-between">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setCategoriesOpen(true)}
                  className="flex h-10 w-10 items-center justify-center rounded-md bg-muted text-foreground [-webkit-tap-highlight-color:transparent]"
                  aria-label="Categorias"
                >
                  <LayoutGrid className="h-5 w-5" aria-hidden="true" />
                </button>
                <SearchFilterButton className="h-10 w-10 rounded-md bg-muted p-0 text-foreground" />
              </div>

              <Link
                to="/"
                className={cn(
                  "absolute left-1/2 top-0 flex h-12 -translate-x-1/2 items-center justify-center",
                  hasSearchFilters ? "max-w-[148px] sm:max-w-[200px]" : "max-w-[calc(100%-6.5rem)]",
                )}
              >
                {renderImpactLogo("max-h-12")}
              </Link>

              {impactCartButton("h-10 w-10 rounded-md bg-foreground text-background")}
            </div>

            {!isLoading && (
              <button
                type="button"
                onClick={() => setHoursModalOpen(true)}
                className={cn(
                  "mx-auto mt-1.5 flex items-center gap-1.5 rounded-[3px] px-2 py-0.5 text-[11px] font-extrabold uppercase tracking-wide [-webkit-tap-highlight-color:transparent]",
                  isOpen ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700",
                )}
              >
                <span className={cn("h-1.5 w-1.5 rounded-full", isOpen ? "bg-emerald-500" : "bg-red-500")} aria-hidden="true" />
                {statusText}
                <ChevronRight className="h-3 w-3 opacity-60" aria-hidden="true" />
              </button>
            )}

            <ImpactSearchField {...searchProps} className="mt-2.5" />
          </div>
        </div>

        <header className="sticky top-0 z-50 hidden bg-background/95 shadow-[0_1px_0_rgb(0_0_0/0.08)] backdrop-blur-xl md:block">
          <div className="mx-auto flex h-[76px] w-full max-w-7xl items-center gap-6 px-8">
            <Link to="/" className="flex h-14 max-w-[200px] shrink-0 items-center">
              {renderImpactLogo("max-h-14")}
            </Link>

            {!isLoading && (
              <button
                type="button"
                onClick={() => setHoursModalOpen(true)}
                className={cn(
                  "hidden shrink-0 items-center gap-1.5 rounded-[3px] px-2.5 py-1.5 text-[11px] font-extrabold uppercase tracking-wide transition-colors lg:flex",
                  isOpen
                    ? "bg-emerald-50 text-emerald-700 [@media(hover:hover)]:hover:bg-emerald-100"
                    : "bg-red-50 text-red-700 [@media(hover:hover)]:hover:bg-red-100",
                )}
              >
                <span className="relative flex h-2 w-2" aria-hidden="true">
                  {isOpen && (
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60 motion-reduce:hidden" />
                  )}
                  <span className={cn("relative inline-flex h-2 w-2 rounded-full", isOpen ? "bg-emerald-500" : "bg-red-500")} />
                </span>
                {statusText}
              </button>
            )}

            <ImpactSearchField {...searchProps} className="mx-auto w-full max-w-xl flex-1" />

            <div className="flex shrink-0 items-center gap-1">
              {!isLoading && (
                <button
                  type="button"
                  onClick={() => setHoursModalOpen(true)}
                  className={cn(
                    "flex h-11 items-center gap-1.5 rounded-md px-3 text-xs font-extrabold uppercase lg:hidden",
                    isOpen ? "text-emerald-700" : "text-red-700",
                  )}
                >
                  <span className={cn("h-2 w-2 rounded-full", isOpen ? "bg-emerald-500" : "bg-red-500")} aria-hidden="true" />
                  {isOpen ? "Aberto" : "Fechado"}
                </button>
              )}
              <button
                type="button"
                onClick={() => setCategoriesOpen(true)}
                className="flex h-11 items-center gap-2 rounded-md px-3 text-foreground transition-colors [@media(hover:hover)]:hover:bg-muted"
                aria-label="Categorias"
              >
                <LayoutGrid className="h-5 w-5" aria-hidden="true" />
                <span className="hidden text-sm font-extrabold uppercase tracking-wide lg:inline">Categorias</span>
              </button>

              <SearchFilterButton className="h-11 rounded-md px-3 text-foreground" />

              {impactCartButton("h-11 gap-2 rounded-md bg-primary px-4 text-primary-foreground [@media(hover:hover)]:hover:bg-foreground")}
            </div>
          </div>
        </header>

        <CategoriesMenu open={categoriesOpen} onClose={() => setCategoriesOpen(false)} />

        <Dialog open={hoursModalOpen} onOpenChange={setHoursModalOpen}>
          <DialogContent className="z-[100] sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Clock className="h-5 w-5 text-primary" />
                Horários de atendimento
              </DialogTitle>
            </DialogHeader>
            <div className="mt-2 divide-y divide-border-subtle">
              {businessHours && businessHours.length > 0 ? (
                WEEKDAYS.map((dayName, idx) => {
                  const rule = businessHours.find((r: BusinessHourRule) => r.days.includes(idx));
                  const isToday = new Date().getDay() === idx;

                  return (
                    <div
                      key={idx}
                      className={cn(
                        "flex justify-between py-2.5 text-sm tabular-nums",
                        isToday ? "font-bold text-primary" : "text-fg-secondary",
                      )}
                    >
                      <span>
                        {dayName}
                        {isToday && <span className="ml-2 text-xs font-semibold">hoje</span>}
                      </span>
                      <span className="text-right">
                        {rule && rule.intervals.length > 0
                          ? rule.intervals.map((i: BusinessHourInterval) => `${i.open} - ${i.close}`).join(", ")
                          : "Fechado"}
                      </span>
                    </div>
                  );
                })
              ) : (
                <p className="py-4 text-center text-muted-foreground">Horários não configurados.</p>
              )}
            </div>
          </DialogContent>
        </Dialog>
      </>
    );
  }

  return (
    <>
      <div className="sticky top-0 z-40 w-full border-b border-border-subtle bg-background/95 backdrop-blur-md md:hidden">
        {!isLoading && (
          isOpen ? (
            <div className="bg-green-600 text-white text-[10px] sm:text-xs font-semibold py-1.5 px-4 text-center flex items-center justify-center gap-1.5 w-full">
              <Clock className="h-3 w-3 shrink-0" />
              <span className="truncate">Loja aberta! {closingTimeStr ? `Atendendo até às ${closingTimeStr}.` : 'Faça seu pedido agora.'}</span>
              <button onClick={() => setHoursModalOpen(true)} className="underline ml-1 shrink-0 hover:text-green-100 transition-colors">Ver horários</button>
            </div>
          ) : (
            <div className="bg-red-500 text-white text-[10px] sm:text-xs font-semibold py-1.5 px-4 text-center flex items-center justify-center gap-1.5 w-full">
              <AlertCircle className="h-3 w-3 shrink-0" />
              <span className="truncate">Loja fechada. {nextOpenDateStr ? `Reabre ${nextOpenDateStr.toLowerCase()}.` : 'Processamento no próximo horário útil.'}</span>
              <button onClick={() => setHoursModalOpen(true)} className="underline ml-1 shrink-0 hover:text-red-100 transition-colors">Ver horários</button>
            </div>
          )
        )}
        <div className="px-4 pb-3 pt-3">
          <div className="mx-auto max-w-7xl space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                onClick={() => setCategoriesOpen(true)}
                className="rounded-full p-1.5 text-fg-subtle transition-colors hover:bg-muted hover:text-fg-secondary impact:flex impact:h-10 impact:w-10 impact:items-center impact:justify-center impact:rounded-md impact:bg-muted impact:text-foreground"
                aria-label="Categorias"
              >
                <LayoutGrid className="h-5 w-5" />
              </button>
              <SearchFilterButton className="p-1.5" />
            </div>

            <Link to="/" className="relative">
              {settings?.logoUrl && (
                <LogoWithHat>
                  <img src={settings?.logoUrl} alt={settings?.storeName || ""} className="h-12 w-auto max-w-full object-contain" />
                </LogoWithHat>
              )}
            </Link>

            <button
              onClick={() => setIsCartOpen(true)}
              className="relative rounded-full p-1.5 text-fg-subtle transition-colors hover:bg-muted hover:text-fg-secondary impact:flex impact:h-10 impact:w-10 impact:items-center impact:justify-center impact:rounded-md impact:bg-foreground impact:text-background impact:hover:bg-foreground impact:hover:text-background"
            >
              <ShoppingCart className="h-5 w-5" />
              {totalItems > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-primary-foreground impact:bg-background impact:font-black impact:text-primary impact:ring-2 impact:ring-primary">
                  {totalItems}
                </span>
              )}
            </button>
          </div>

          <div className="flex items-center gap-2 rounded-full border border-border-subtle bg-muted/80 px-4 py-2 transition-colors focus-within:border-border focus-within:ring-2 focus-within:ring-ring/25 impact:h-11 impact:rounded-md impact:border-transparent impact:bg-muted">
            <Search className="h-4 w-4 shrink-0 text-primary" aria-hidden />
            <input
              type="text"
              value={searchTerm}
              onChange={(event) => handleSearchChange(event.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Faça sua busca"
              className="w-full bg-transparent text-base text-fg-secondary placeholder:text-fg-subtle focus:outline-none md:text-sm"
            />
            {searchTerm.trim() && (
              <button
                type="button"
                onClick={handleClearSearch}
                className="shrink-0 rounded-full text-fg-subtle transition-colors hover:bg-background hover:text-fg-secondary"
                aria-label="Limpar busca"
              >
                <X className="h-4 w-4" />
              </button>
            )}
            <button type="button" onClick={handleSearchSubmit} className="text-primary hover:text-primary/80" aria-label="Buscar">
              <Search className="h-4 w-4" />
            </button>
          </div>
          </div>
        </div>
      </div>

      <header className="sticky top-0 z-50 hidden border-b border-border-subtle bg-background/95 backdrop-blur-md md:block flex flex-col">
        {!isLoading && (
          isOpen ? (
            <div className="bg-green-600 text-white text-xs font-semibold py-2 px-4 text-center flex items-center justify-center gap-2">
              <Clock className="h-4 w-4" />
              <span>A loja está aberta. {closingTimeStr ? `Atendendo até às ${closingTimeStr}!` : 'Recebendo pedidos normalmente!'}</span>
              <button onClick={() => setHoursModalOpen(true)} className="underline ml-2 hover:text-green-100 transition-colors">Ver horários</button>
            </div>
          ) : (
            <div className="bg-red-500 text-white text-xs font-semibold py-2 px-4 text-center flex items-center justify-center gap-2">
              <AlertCircle className="h-4 w-4" />
              <span>A loja está fechada. {nextOpenDateStr ? `Reabriremos ${nextOpenDateStr.toLowerCase()}.` : 'Os pedidos serão processados no próximo horário útil.'}</span>
              <button onClick={() => setHoursModalOpen(true)} className="underline ml-2 hover:text-red-100 transition-colors">Ver horários</button>
            </div>
          )
        )}
        <div className="mx-auto flex h-20 max-w-7xl w-full items-center justify-between px-8">
          <div className="flex items-center gap-6">
            <Link to="/" className="flex items-center gap-2">
              {settings?.logoUrl && (
                <LogoWithHat>
                  <img src={settings?.logoUrl} alt={settings?.storeName || ""} className="h-20 w-auto max-w-full object-contain" />
                </LogoWithHat>
              )}
            </Link>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-2 rounded-full border border-border-subtle bg-muted/80 px-4 py-2 transition-colors focus-within:border-border focus-within:ring-2 focus-within:ring-ring/25 impact:h-11 impact:rounded-md impact:border-transparent impact:bg-muted">
              <input
                type="text"
                value={searchTerm}
                onChange={(event) => handleSearchChange(event.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Faça sua busca"
                className="w-40 bg-transparent text-sm text-fg-secondary placeholder:text-fg-subtle focus:outline-none lg:w-52"
              />
              {searchTerm.trim() && (
                <button
                  type="button"
                  onClick={handleClearSearch}
                  className="rounded-full text-fg-subtle transition-colors hover:bg-background hover:text-fg-secondary"
                  aria-label="Limpar busca"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
              <button type="button" onClick={handleSearchSubmit} className="text-primary hover:text-primary/80" aria-label="Buscar">
                <Search className="h-4 w-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => setCategoriesOpen(true)}
              className="rounded-full p-2 text-fg-subtle transition-colors hover:bg-muted hover:text-fg-secondary impact:flex impact:h-11 impact:items-center impact:gap-2 impact:rounded-md impact:px-3 impact:text-foreground"
              aria-label="Categorias"
            >
              <LayoutGrid className="h-5 w-5" />
              <span className="hidden text-sm font-extrabold uppercase tracking-wide lg:impact:inline">Categorias</span>
            </button>

            <SearchFilterButton />

            <button
              onClick={() => setIsCartOpen(true)}
              className="relative rounded-full p-2 text-fg-subtle transition-colors hover:bg-muted hover:text-fg-secondary impact:flex impact:h-11 impact:items-center impact:gap-2 impact:rounded-md impact:bg-primary impact:px-4 impact:text-primary-foreground impact:hover:bg-foreground impact:hover:text-background"
            aria-label="Abrir sacola"
            >
              <ShoppingCart className="h-5 w-5" />
              <span className="hidden text-sm font-extrabold uppercase tracking-wide lg:impact:inline">Sacola</span>
              {totalItems > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-primary-foreground impact:bg-background impact:font-black impact:text-primary impact:ring-2 impact:ring-primary">
                  {totalItems}
                </span>
              )}
            </button>
          </div>
        </div>
      </header>

      <CategoriesMenu open={categoriesOpen} onClose={() => setCategoriesOpen(false)} />

      <Dialog open={hoursModalOpen} onOpenChange={setHoursModalOpen}>
        <DialogContent className="sm:max-w-md z-[100]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Clock className="h-5 w-5 text-primary" />
              Horários de Atendimento
            </DialogTitle>
          </DialogHeader>
          <div className="mt-4 space-y-3">
            {businessHours && businessHours.length > 0 ? (
              WEEKDAYS.map((dayName, idx) => {
                const rule = businessHours.find((r: any) => r.days.includes(idx));
                const isToday = new Date().getDay() === idx;
                
                return (
                  <div key={idx} className={`flex justify-between py-2 border-b border-border-subtle last:border-0 ${isToday ? 'font-bold text-primary' : 'text-fg-secondary'}`}>
                    <span>{dayName}</span>
                    <span className="text-right">
                      {rule && rule.intervals.length > 0 
                        ? rule.intervals.map((i: any) => `${i.open} - ${i.close}`).join(', ')
                        : 'Fechado'
                      }
                    </span>
                  </div>
                );
              })
            ) : (
              <p className="text-center text-muted-foreground py-4">Horários não configurados.</p>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default SiteHeader;
