import { cx } from "./cx";
import { encodeQr, type QrEcc } from "./qr-encoder";

export type QrCodeProps = {
  /** Textul codificat (ex. URI-ul otpauth:// pentru TOTP). */
  value: string;
  /** Latura în px (implicit 176). */
  size?: number;
  /** Nivel de corecție (implicit "M"). */
  ecc?: QrEcc;
  /** Zona liniștită, în module (implicit 3). */
  margin?: number;
  /** Descriere accesibilă. */
  label?: string;
  className?: string;
};

/**
 * Cod QR ca SVG (fără dependențe; randabil pe server). Module închise pe fond
 * alb — cititoarele au nevoie de contrast închis-pe-deschis.
 */
export function QrCode({ value, size = 176, ecc = "M", margin = 3, label = "Cod QR", className }: QrCodeProps) {
  const qr = encodeQr(value, ecc);
  const dim = qr.size + margin * 2;
  let d = "";
  for (let y = 0; y < qr.size; y++) {
    let x = 0;
    while (x < qr.size) {
      if (!qr.modules[y][x]) {
        x++;
        continue;
      }
      const start = x;
      while (x < qr.size && qr.modules[y][x]) x++;
      d += `M${start + margin} ${y + margin}h${x - start}v1h-${x - start}z`;
    }
  }
  return (
    <svg
      role="img"
      aria-label={label}
      width={size}
      height={size}
      viewBox={`0 0 ${dim} ${dim}`}
      shapeRendering="crispEdges"
      className={cx("block rounded-md", className)}
    >
      <rect width={dim} height={dim} fill="var(--paper)" />
      <path d={d} fill="var(--paper-ink)" />
    </svg>
  );
}
