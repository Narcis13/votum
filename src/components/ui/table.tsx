import type { HTMLAttributes, ReactNode, TableHTMLAttributes, TdHTMLAttributes, ThHTMLAttributes } from "react";
import { cx } from "./cx";

export type TableContainerProps = {
  /** Antet opțional deasupra tabelului (titlu stânga, acțiuni/filtre dreapta). */
  title?: ReactNode;
  actions?: ReactNode;
  /** Bară sub tabel (ex. <Pagination/>). */
  footer?: ReactNode;
  className?: string;
  children: ReactNode;
};

/** Card cu derulare orizontală pentru tabele late. */
export function TableContainer({ title, actions, footer, className, children }: TableContainerProps) {
  return (
    <div className={cx("card min-w-0 overflow-hidden", className)}>
      {(title || actions) && (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line px-4 py-3">
          {title && <h2 className="text-md font-semibold">{title}</h2>}
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
      )}
      <div className="overflow-x-auto">{children}</div>
      {footer && <div className="border-t border-line px-4 py-2.5">{footer}</div>}
    </div>
  );
}

export type TableProps = TableHTMLAttributes<HTMLTableElement> & {
  /**
   * Sub 640px rândurile devin carduri stivuite: fiecare `<Td label="…">` își
   * afișează eticheta, iar `<Td primary>` devine titlul rândului.
   * Fără `stack`, tabelul derulează orizontal în TableContainer.
   */
  stack?: boolean;
  /** Lățime minimă înainte să apară derularea orizontală (fără `stack`). */
  minWidth?: number;
};

export function Table({ stack, minWidth, className, style, ...rest }: TableProps) {
  return (
    <table
      className={cx("table", stack && "table-stack", className)}
      style={minWidth ? { minWidth, ...style } : style}
      {...rest}
    />
  );
}

export type ThProps = ThHTMLAttributes<HTMLTableCellElement> & {
  align?: "left" | "right" | "center";
  /** Ascunde coloana sub un breakpoint (pentru tabelele fără `stack`). */
  hideBelow?: "sm" | "md" | "lg";
};

const HIDE = { sm: "max-sm:hidden", md: "max-md:hidden", lg: "max-lg:hidden" } as const;
const ALIGN = { left: "text-left", right: "text-right", center: "text-center" } as const;

export function Th({ align = "left", hideBelow, className, scope = "col", ...rest }: ThProps) {
  return <th scope={scope} className={cx(ALIGN[align], hideBelow && HIDE[hideBelow], className)} {...rest} />;
}

export type TdProps = TdHTMLAttributes<HTMLTableCellElement> & {
  /** Eticheta afișată în modul stivuit (de obicei identică cu antetul coloanei). */
  label?: string;
  /** Celula principală a rândului (titlu în modul stivuit). */
  primary?: boolean;
  align?: "left" | "right" | "center";
  /** Cifre tabulare. */
  numeric?: boolean;
  /** Text secundar (muted, 12px). */
  muted?: boolean;
  hideBelow?: "sm" | "md" | "lg";
};

export function Td({ label, primary, align = "left", numeric, muted, hideBelow, className, ...rest }: TdProps) {
  return (
    <td
      data-label={label}
      data-primary={primary ? "" : undefined}
      className={cx(
        ALIGN[align],
        numeric && "num",
        muted && "text-sm text-muted",
        hideBelow && HIDE[hideBelow],
        className,
      )}
      {...rest}
    />
  );
}

/** Rând gol care ocupă toate coloanele (ex. „Niciun rezultat pentru filtrele alese”). */
export function TableEmptyRow({
  colSpan,
  children,
  className,
}: { colSpan: number; children: ReactNode } & Pick<HTMLAttributes<HTMLTableCellElement>, "className">) {
  return (
    <tr className="hover:!bg-transparent">
      <td colSpan={colSpan} className={cx("!py-10 text-center text-muted", className)}>
        {/* Rămâne în zona vizibilă când tabelul are minWidth și derulează orizontal pe mobil. */}
        <div className="sticky left-4 max-w-[min(100%,calc(100vw-4rem))]">{children}</div>
      </td>
    </tr>
  );
}
