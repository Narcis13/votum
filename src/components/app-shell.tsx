import type { ReactNode } from "react";

export { AppShellFrame, ROLE_LABEL, type AppShellFrameProps, type ShellOrg, type ShellBilling, type ShellRole } from "./shell/app-shell";

/**
 * @deprecated Cadrul aplicației e aplicat automat de `src/app/app/layout.tsx`.
 * Păstrat doar pentru compatibilitate cu paginile vechi: randează copiii, nimic altceva.
 */
export function AppShell({ children }: { children: ReactNode; userName?: string }) {
  return <>{children}</>;
}
