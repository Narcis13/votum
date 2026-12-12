import type { ReactNode } from "react";
import { CopyButton } from "./copy";
import { cx } from "./cx";

export type CodeBlockProps = {
  code: string;
  /** Etichetă în antet (ex. "bash", "JSON", "Node.js"). */
  language?: string;
  /** Titlu în antet (înlocuiește limbajul ca text principal). */
  title?: ReactNode;
  /** Buton „Copiază” (implicit true). */
  copy?: boolean;
  /** Înălțime maximă înainte de derulare (px). */
  maxHeight?: number;
  className?: string;
};

/** Bloc de cod monospațiat cu antet și buton de copiere. */
export function CodeBlock({ code, language, title, copy = true, maxHeight, className }: CodeBlockProps) {
  const hasHeader = Boolean(title || language || copy);
  return (
    <div className={cx("min-w-0 overflow-hidden rounded-lg border border-line bg-bg", className)}>
      {hasHeader && (
        <div className="flex items-center justify-between gap-3 border-b border-line bg-elev py-1.5 pl-3.5 pr-1.5">
          <span className="truncate text-xs text-muted">
            {title ?? <span className="mono uppercase tracking-[0.04em]">{language}</span>}
          </span>
          {copy && <CopyButton value={code} variant="ghost" size="sm" />}
        </div>
      )}
      <pre className="code-block" style={maxHeight ? { maxHeight } : undefined}>
        <code>{code}</code>
      </pre>
    </div>
  );
}
