import type { CSSProperties } from "react";
import type { ParticleKind } from "@/seasonal/seasonal-themes";
import "./seasonal-decorations.css";

const CONFETTI_COLORS = ["#facc15", "#e5e7eb", "#fbbf24", "#f59e0b", "#cbd5e1"];

/** Poucas partículas (leve em celular fraco). Valores fixos: igual em toda carga, sem Math.random. */
const FLAKES = Array.from({ length: 28 }, (_, i) => ({
  left: `${(i * 37) % 100}%`,
  size: `${3 + (i % 4) * 1.5}px`,
  opacity: 0.55 + (i % 5) * 0.09,
  duration: `${9 + (i % 7) * 1.6}s`,
  delay: `-${(i * 1.3) % 12}s`,
  drift: `${(i % 2 === 0 ? 1 : -1) * (10 + (i % 5) * 6)}px`,
  color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
}));

interface SnowLayerProps {
  /** Neve (flocos brancos, Natal) ou confete dourado/prateado (Ano Novo). */
  kind?: ParticleKind;
  /** Dentro de um quadro (prévia do admin) em vez da tela inteira. */
  contained?: boolean;
}

/** Partículas caindo por cima da loja. Não recebe clique; some com "reduzir movimento" (no CSS). */
export default function SnowLayer({ kind = "snow", contained = false }: SnowLayerProps) {
  const classes = ["ssn-layer", kind === "confetti" ? "ssn-confetti" : "", contained ? "ssn-contained" : ""]
    .filter(Boolean)
    .join(" ");
  return (
    <div className={classes} data-testid="seasonal-snow" data-kind={kind} aria-hidden="true">
      {FLAKES.map((f, i) => (
        <span
          key={i}
          className="ssn-flake"
          style={
            {
              "--ssn-left": f.left,
              "--ssn-size": f.size,
              "--ssn-opacity": f.opacity,
              "--ssn-duration": f.duration,
              "--ssn-delay": f.delay,
              "--ssn-drift": f.drift,
              "--ssn-color": f.color,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}
