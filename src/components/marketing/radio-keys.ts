import type { KeyboardEvent } from "react";

/**
 * Navigare cu tastatura într-un radiogroup din butoane (WAI-ARIA):
 * săgețile mută selecția și focusul, Home/End sar la capete.
 * Folosește împreună cu tabIndex = selectat ? 0 : -1 (roving tabindex).
 */
export function radioKeyDown<T extends string>(e: KeyboardEvent<HTMLElement>, ids: readonly T[], current: T, select: (id: T) => void) {
  const i = ids.indexOf(current);
  let next = -1;
  if (e.key === "ArrowRight" || e.key === "ArrowDown") next = (i + 1) % ids.length;
  else if (e.key === "ArrowLeft" || e.key === "ArrowUp") next = (i - 1 + ids.length) % ids.length;
  else if (e.key === "Home") next = 0;
  else if (e.key === "End") next = ids.length - 1;
  if (next < 0) return;
  e.preventDefault();
  select(ids[next]);
  const group = e.currentTarget.closest('[role="radiogroup"]');
  const buttons = group?.querySelectorAll<HTMLElement>('[role="radio"]');
  buttons?.[next]?.focus();
}
