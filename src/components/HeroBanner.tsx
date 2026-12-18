import * as React from "react";
import { useStoreSettings } from "@/hooks/useStoreSettings";
import { isImpactTemplate } from "@/lib/store-template";
import { cn } from "@/lib/utils";
import Autoplay from "embla-carousel-autoplay";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
  type CarouselApi,
} from "@/components/ui/carousel";

const HeroBanner = () => {
  const { data: settings } = useStoreSettings();
  const [api, setApi] = React.useState<CarouselApi>();
  const [current, setCurrent] = React.useState(0);

  const banners = settings?.bannerUrls || [];

  const plugin = React.useRef(
    Autoplay({ delay: 5000, stopOnInteraction: false })
  );

  React.useEffect(() => {
    if (!api) return;
    const onSelect = () => setCurrent(api.selectedScrollSnap());
    onSelect();
    api.on("select", onSelect);
    return () => {
      api.off("select", onSelect);
    };
  }, [api]);

  if (!banners.length) return null;

  const isImpact = isImpactTemplate(settings?.templateId);

  if (isImpact) {
    return (
      <section className="pt-3 md:pt-6">
        <div className="mx-auto max-w-7xl px-4 md:px-8">
          <Carousel
            className="group relative w-full"
            opts={{ loop: true }}
            plugins={[plugin.current]}
            setApi={setApi}
            onMouseEnter={plugin.current.stop}
            onMouseLeave={plugin.current.reset}
          >
            <CarouselContent className="ml-0">
              {banners.map((url, i) => (
                <CarouselItem key={i} className="min-w-full pl-0">
                  <div className="relative w-full overflow-hidden rounded-md bg-muted">
                    <img
                      src={url}
                      alt={`Banner da loja ${i + 1}`}
                      className="block h-auto w-full"
                      loading={i === 0 ? "eager" : "lazy"}
                      fetchpriority={i === 0 ? "high" : "auto"}
                      decoding="async"
                    />
                    <div className="pointer-events-none absolute inset-0 rounded-[inherit] ring-1 ring-inset ring-black/5" />
                  </div>
                </CarouselItem>
              ))}
            </CarouselContent>
            {banners.length > 1 && (
              <>
                <CarouselPrevious className="left-4 top-1/2 hidden h-10 w-10 -translate-y-1/2 rounded-md border-0 bg-background/90 shadow-float backdrop-blur transition-opacity md:flex md:opacity-0 md:group-hover:opacity-100" />
                <CarouselNext className="right-4 top-1/2 hidden h-10 w-10 -translate-y-1/2 rounded-md border-0 bg-background/90 shadow-float backdrop-blur transition-opacity md:flex md:opacity-0 md:group-hover:opacity-100" />
                <div className="mt-3 flex justify-center gap-1.5">
                  {banners.map((_, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => api?.scrollTo(i)}
                      aria-label={`Ir para o banner ${i + 1}`}
                      aria-current={current === i}
                      className="flex h-4 items-center justify-center px-0.5"
                    >
                      <span
                        className={cn(
                          "block h-1 rounded-none transition-all duration-300",
                          current === i ? "w-8 bg-primary" : "w-3 bg-foreground/20"
                        )}
                      />
                    </button>
                  ))}
                </div>
              </>
            )}
          </Carousel>
        </div>
      </section>
    );
  }

  const isClassic = !settings?.templateId || settings?.templateId === "classic";

  return (
    <section className={isClassic ? "bg-background pt-3 sm:pt-4 md:pt-6" : "bg-transparent pt-2 md:pt-4"}>
      <div className={isClassic ? "mx-auto max-w-7xl px-4 md:px-8" : "w-full"}>
        <Carousel
          className="w-full relative rounded-sm md:rounded-sm overflow-hidden group"
          opts={{ loop: true }}
          plugins={[plugin.current]}
          onMouseEnter={plugin.current.stop}
          onMouseLeave={plugin.current.reset}
        >
          <CarouselContent className="ml-0">
            {banners.map((url, i) => (
              <CarouselItem key={i} className="pl-0 min-w-full">
                <div className="w-full relative overflow-hidden rounded-xl bg-secondary/10">
                  <img
                    src={url}
                    alt={`Banner da loja ${i + 1}`}
                    className="w-full h-auto block rounded-xl"
                    loading={i === 0 ? "eager" : "lazy"}
                    fetchpriority={i === 0 ? "high" : "auto"}
                    decoding="async"
                  />
                </div>
              </CarouselItem>
            ))}
          </CarouselContent>
          {banners.length > 1 && (
            <>
              <CarouselPrevious className="absolute left-4 top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 transition-opacity" />
              <CarouselNext className="absolute right-4 top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 transition-opacity" />
            </>
          )}
        </Carousel>
      </div>
    </section>
  );
};

export default HeroBanner;
