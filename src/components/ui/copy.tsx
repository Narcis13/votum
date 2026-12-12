"use client";

import { useEffect, useRef, useState } from "react";
import { Button, type ButtonSize, type ButtonVariant } from "./button";

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Fallback pentru contexte fără Clipboard API (http, iframe-uri).
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch {
      ok = false;
    }
    document.body.removeChild(ta);
    return ok;
  }
}

export type CopyButtonProps = {
  /** Textul copiat. */
  value: string;
  label?: string;
  copiedLabel?: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  onCopied?: () => void;
  className?: string;
};

/** Copiază în clipboard și arată „Copiat” ~1.6s (anunțat și cititoarelor de ecran). */
export function CopyButton({
  value,
  label = "Copiază",
  copiedLabel = "Copiat",
  variant = "default",
  size = "sm",
  onCopied,
  className,
}: CopyButtonProps) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  return (
    <Button
      variant={variant}
      size={size}
      className={className}
      aria-live="polite"
      onClick={async () => {
        const ok = await copyText(value);
        setState(ok ? "copied" : "failed");
        if (ok) onCopied?.();
        clearTimeout(timer.current);
        timer.current = setTimeout(() => setState("idle"), 1600);
      }}
    >
      {state === "copied" ? (
        <>
          <span aria-hidden className="text-ok">
            ✓
          </span>
          {copiedLabel}
        </>
      ) : state === "failed" ? (
        "Nu s-a putut copia"
      ) : (
        label
      )}
    </Button>
  );
}
