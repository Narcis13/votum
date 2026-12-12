"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ConfirmDialog } from "@/components/ui";

/**
 * Protecție la plecare: `beforeunload` + interceptarea linkurilor interne
 * (inclusiv cele din bara laterală) cât timp `active` e true.
 */
export function LeaveGuard({
  active,
  title = "Pleci de pe pagină?",
  description,
  confirmLabel = "Pleacă oricum",
}: {
  active: boolean;
  title?: string;
  description: string;
  confirmLabel?: string;
}) {
  const router = useRouter();
  const [target, setTarget] = useState<string | null>(null);
  const activeRef = useRef(active);
  useEffect(() => {
    activeRef.current = active;
  }, [active]);

  useEffect(() => {
    function onBeforeUnload(e: BeforeUnloadEvent) {
      if (!activeRef.current) return;
      e.preventDefault();
      e.returnValue = "";
    }
    function onClick(e: MouseEvent) {
      if (!activeRef.current || e.defaultPrevented || e.button !== 0) return;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as HTMLElement | null)?.closest("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;
      e.preventDefault();
      e.stopPropagation();
      setTarget(url.pathname + url.search + url.hash);
    }
    window.addEventListener("beforeunload", onBeforeUnload);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      document.removeEventListener("click", onClick, true);
    };
  }, []);

  return (
    <ConfirmDialog
      open={target !== null}
      onClose={() => setTarget(null)}
      onConfirm={() => {
        const t = target;
        activeRef.current = false;
        if (t) router.push(t);
      }}
      title={title}
      description={description}
      confirmLabel={confirmLabel}
      cancelLabel="Rămân"
    />
  );
}
