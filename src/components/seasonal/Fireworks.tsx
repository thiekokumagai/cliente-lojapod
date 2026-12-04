import type { CSSProperties } from "react";
import "./fireworks.css";

const BURSTS = [
  { x: "28%", y: "32%", color: "#facc15", delay: 0 },
  { x: "72%", y: "28%", color: "#e5e7eb", delay: 0.35 },
  { x: "50%", y: "22%", color: "#f59e0b", delay: 0.7 },
];
const ANGLES = Array.from({ length: 12 }, (_, i) => i * 30);

interface FireworksProps {
  message: string;
  /** Dentro de um quadro (prévia do admin) em vez da tela inteira. */
  contained?: boolean;
}

/** Efeito "Fogos" (Ano Novo). Este módulo (e o CSS) só é baixado quando o efeito vai aparecer. */
export default function Fireworks({ message, contained = false }: FireworksProps) {
  return (
    <div
      className={`sfw-root${contained ? " sfw-contained" : ""}`}
      data-testid="fireworks-opening"
      role="status"
      aria-live="polite"
    >
      {BURSTS.map((b, i) => (
        <div key={i} className="sfw-burst" aria-hidden="true" style={{ "--sfw-x": b.x, "--sfw-y": b.y } as CSSProperties}>
          {ANGLES.map((angle) => (
            <span
              key={angle}
              className="sfw-spark"
              style={
                { "--sfw-angle": `${angle}deg`, "--sfw-color": b.color, "--sfw-delay": `${b.delay}s` } as CSSProperties
              }
            />
          ))}
        </div>
      ))}
      <p className="sfw-message">{message}</p>
    </div>
  );
}
