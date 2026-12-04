import type { CSSProperties } from "react";
import "./seasonal-decorations.css";

const DEFAULT_COLORS = ["#ef4444", "#22c55e", "#facc15", "#3b82f6"];
const TOTAL_BULBS = 36;

interface LightsStripProps {
  /** Cores das luzinhas (do tema). */
  colors?: string[];
  /** Menos lâmpadas para quadros estreitos (prévia do admin). */
  bulbs?: number;
}

/** Pisca-pisca: fileira de luzinhas no topo da loja. Com "reduzir movimento" fica aceso sem piscar. */
export default function LightsStrip({ colors = DEFAULT_COLORS, bulbs = TOTAL_BULBS }: LightsStripProps) {
  const palette = colors.length > 0 ? colors : DEFAULT_COLORS;
  return (
    <div className="sli-strip" data-testid="seasonal-lights" aria-hidden="true">
      {Array.from({ length: bulbs }, (_, i) => (
        <span
          key={i}
          className="sli-bulb"
          style={
            { "--sli-color": palette[i % palette.length], "--sli-delay": `${(i % 4) * 0.35}s` } as CSSProperties
          }
        />
      ))}
    </div>
  );
}
