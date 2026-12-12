import type { ReactNode } from "react";

export type CodeLang = "bash" | "json" | "js" | "http" | "text";

const KEYWORDS = new Set([
  "const",
  "let",
  "await",
  "async",
  "import",
  "from",
  "return",
  "if",
  "else",
  "function",
  "new",
  "export",
  "throw",
  "true",
  "false",
  "null",
  "curl",
  "POST",
  "GET",
  "PATCH",
  "DELETE",
]);

/**
 * Evidențiere minimală, pe server (fără dependențe): comentarii, șiruri,
 * chei JSON, numere, cuvinte-cheie. Suficient pentru exemplele de pe site.
 */
function highlight(code: string, lang: CodeLang): ReactNode[] {
  if (lang === "text") return [code];
  const re =
    lang === "bash"
      ? /(#[^\n]*)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|(\s-{1,2}[A-Za-z][\w-]*)|(\b\d+(?:\.\d+)?\b)|([A-Za-z_]+)/g
      : /(\/\/[^\n]*)|("(?:\\.|[^"\\])*"(?=\s*:)|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`)|(\b\d+(?:\.\d+)?\b)|([A-Za-z_$][\w$]*(?=\())|([A-Za-z_$][\w$]*)/g;
  const out: ReactNode[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(code))) {
    if (m.index > last) out.push(code.slice(last, m.index));
    const [tok] = m;
    let cls: string | null = null;
    if (m[1]) cls = "tk-c";
    else if (m[2]) {
      const isKey = lang !== "bash" && /^"/.test(tok) && /^\s*:/.test(code.slice(m.index + tok.length));
      cls = isKey ? "tk-k" : "tk-s";
    } else if (lang === "bash") {
      if (m[3]) cls = "tk-p";
      else if (m[4]) cls = "tk-n";
      else if (m[5]) cls = KEYWORDS.has(tok) ? "tk-f" : null;
    } else {
      if (m[3]) cls = "tk-n";
      else if (m[4]) cls = "tk-f";
      else if (m[5]) cls = KEYWORDS.has(tok) ? "tk-k" : null;
    }
    out.push(
      cls ? (
        <span key={i++} className={cls}>
          {tok}
        </span>
      ) : (
        tok
      ),
    );
    last = m.index + tok.length;
  }
  if (last < code.length) out.push(code.slice(last));
  return out;
}

export function Code({ code, lang = "text" }: { code: string; lang?: CodeLang }) {
  return (
    <pre className="mk-code">
      <code>{highlight(code.replace(/\n$/, ""), lang)}</code>
    </pre>
  );
}

export function CodeBlock({
  code,
  lang = "text",
  title,
  meta,
}: {
  code: string;
  lang?: CodeLang;
  title?: string;
  meta?: string;
}) {
  return (
    <div className="mk-frame">
      {title ? (
        <div className="mk-frame-bar justify-between">
          <span className="mono truncate text-[11px] text-muted">{title}</span>
          {meta ? <span className="text-[11px] text-faint">{meta}</span> : null}
        </div>
      ) : null}
      <Code code={code} lang={lang} />
    </div>
  );
}
