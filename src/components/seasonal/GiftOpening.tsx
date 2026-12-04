import type { CSSProperties } from "react";
import "./gift-opening.css";

const SPARKLE_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315, 22, 202];

interface GiftOpeningProps {
  message: string;
  /** Dentro de um quadro (prévia do admin) em vez da tela inteira. */
  contained?: boolean;
}

/** Desenho do "Presente abrindo". Este módulo (e o CSS) só é baixado quando o efeito vai aparecer. */
export default function GiftOpening({ message, contained = false }: GiftOpeningProps) {
  return (
    <div
      className={`sgo-root${contained ? " sgo-contained" : ""}`}
      data-testid="gift-opening"
      role="status"
      aria-live="polite"
    >
      <div className="sgo-stage">
        <div className="sgo-box" aria-hidden="true">
          <div className="sgo-sparkles">
            {SPARKLE_ANGLES.map((angle) => (
              <span key={angle} className="sgo-sparkle" style={{ "--sgo-angle": `${angle}deg` } as CSSProperties} />
            ))}
          </div>
          <div className="sgo-body" />
          <div className="sgo-lid">
            <div className="sgo-bow" />
          </div>
        </div>
        <p className="sgo-message">{message}</p>
      </div>
    </div>
  );
}
