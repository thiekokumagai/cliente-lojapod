import { MessageCircle } from "lucide-react";
import { useStoreSettings } from "@/hooks/useStoreSettings";
import { formatWhatsAppNumber } from "@/utils/phone";

interface ProductContactProps {
  isDesktop?: boolean;
  productName?: string;
}

const ProductContact = ({ isDesktop = false, productName }: ProductContactProps) => {
  const { data: settings } = useStoreSettings();
  const phone = formatWhatsAppNumber(settings?.phone);
  
  if (!phone) return null;

  const text = productName 
    ? `Olá, tenho uma dúvida sobre o produto: ${productName}`
    : "Olá, tenho uma dúvida";
  const href = `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;

  const handleClick = (e: React.MouseEvent) => {
    e.preventDefault();
    const encodedText = encodeURIComponent(text);
    const urlApp = `whatsapp://send?phone=${phone}&text=${encodedText}`;
    const urlWeb = `https://wa.me/${phone}?text=${encodedText}`;
    const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

    if (isMobile) {
      window.location.href = urlApp;
      setTimeout(() => {
        if (document.visibilityState === "visible") {
          window.open(urlWeb, "_blank", "noopener,noreferrer");
        }
      }, 1500);
    } else {
      window.open(urlWeb, "_blank", "noopener,noreferrer");
    }
  };

  if (isDesktop) {
    return (
      <div className="mt-10 text-center">
        <p className="text-[14px] text-[#7f7f7f]">Ficou com alguma dúvida?</p>
        <a
          href={href}
          onClick={handleClick}
          target="_blank"
          rel="noopener noreferrer"
          className="mx-auto mt-3 inline-flex rounded-xl border border-primary px-5 py-2.5 text-base text-primary cursor-pointer impact:rounded-[3px] impact:border-2 impact:border-foreground impact:text-sm impact:font-extrabold impact:uppercase impact:tracking-wide impact:text-foreground"
        >
          Falar com o vendedor
        </a>
      </div>
    );
  }

  return (
    <div className="mt-10 text-center">
      <p className="text-[14px] text-[#7f7f7f]">Ficou com alguma dúvida?</p>
      <a
        href={href}
        onClick={handleClick}
        target="_blank"
        rel="noopener noreferrer"
        className="mx-auto mt-3 inline-flex rounded-xl border border-primary px-5 py-2.5 text-base text-primary cursor-pointer impact:rounded-[3px] impact:border-2 impact:border-foreground impact:text-sm impact:font-extrabold impact:uppercase impact:tracking-wide impact:text-foreground"
      >
        <MessageCircle className="mr-2 h-4 w-4" />
        Falar com o vendedor
      </a>
    </div>
  );
};

export default ProductContact;
