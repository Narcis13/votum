/**
 * Semnături „de mână” desenate ca trasee SVG. `pathLength=1` permite
 * animarea cu stroke-dashoffset (o singură dată, vezi .mk-sig-draw);
 * sub prefers-reduced-motion animația e oprită și semnătura apare completă.
 */

const ANA_MAIN =
  "M10 60 C 16 44, 26 22, 38 12 C 43 8, 46 13, 45 22 C 43 36, 40 50, 42 60 " +
  "C 38 50, 26 46, 17 45 C 30 43, 46 41, 58 39 " +
  "C 62 31, 64 23, 63 17 C 62 27, 60 44, 62 55 " +
  "C 66 45, 72 40, 77 44 C 81 49, 75 55, 71 51 C 68 46, 76 42, 83 44 " +
  "C 85 50, 84 55, 87 55 C 89 47, 93 42, 97 46 C 99 50, 99 55, 103 55 " +
  "C 109 53, 113 47, 109 44 C 104 44, 102 53, 109 55 C 113 56, 117 52, 121 48 " +
  "C 123 46, 127 46, 125 50 C 123 54, 118 57, 123 57 C 129 57, 133 51, 135 47 " +
  "C 131 45, 129 53, 135 55 C 141 56, 145 51, 147 47 " +
  "C 147 53, 149 57, 153 55 C 157 53, 159 47, 159 45 C 159 51, 161 57, 167 55 " +
  "C 177 51, 188 42, 200 34";
const ANA_FLOURISH = "M28 70 C 78 63, 140 61, 206 56";

const MIHAI_MAIN =
  "M12 54 C 16 40, 20 26, 24 20 C 26 30, 28 44, 30 50 C 34 38, 38 26, 42 20 " +
  "C 43 32, 44 46, 47 54 C 52 46, 56 40, 61 42 C 65 44, 60 52, 56 50 " +
  "C 62 44, 70 40, 78 41 C 82 34, 84 26, 86 18 C 85 30, 84 44, 86 52 " +
  "C 92 46, 98 42, 104 44 C 110 46, 106 54, 100 52 C 108 48, 118 44, 128 42 " +
  "C 140 40, 156 38, 170 30";
const MIHAI_FLOURISH = "M40 64 C 70 58, 110 56, 150 54";

/** Pentru imaginile OG (aceeași semnătură ca în machete). */
export const SIGNATURE_PATHS = { main: ANA_MAIN, flourish: ANA_FLOURISH };

export function Signature({
  who = "ana",
  draw = false,
  className = "",
  strokeWidth = 2,
  title,
}: {
  who?: "ana" | "mihai";
  draw?: boolean;
  className?: string;
  strokeWidth?: number;
  title?: string;
}) {
  const [main, flourish] = who === "ana" ? [ANA_MAIN, ANA_FLOURISH] : [MIHAI_MAIN, MIHAI_FLOURISH];
  return (
    <svg
      viewBox="0 0 216 78"
      className={`mk-sig ${draw ? "mk-sig-draw" : ""} ${className}`}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      <path d={main} pathLength={1} strokeWidth={strokeWidth} />
      <path d={flourish} pathLength={1} strokeWidth={strokeWidth * 0.8} />
    </svg>
  );
}
