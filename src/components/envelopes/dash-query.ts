/** Interogarea listei de documente (URL ↔ API) — folosită și pe server. */

export const TABS = [
  { value: "all", label: "Toate", statuses: "" },
  { value: "draft", label: "Ciorne", statuses: "draft" },
  { value: "sent", label: "În așteptare", statuses: "sent" },
  { value: "completed", label: "Finalizate", statuses: "completed" },
  { value: "declined", label: "Refuzate", statuses: "declined" },
  { value: "closed", label: "Anulate / expirate", statuses: "voided,expired" },
] as const;
export type TabValue = (typeof TABS)[number]["value"];

export const SORTS = [
  { value: "created_desc", label: "Cele mai noi" },
  { value: "updated_desc", label: "Activitate recentă" },
  { value: "created_asc", label: "Cele mai vechi" },
] as const;
export type SortValue = (typeof SORTS)[number]["value"];

export type DashQuery = { tab: TabValue; q: string; tag: string; sort: SortValue; page: number };

export const PAGE_SIZE = 20;

export function parseDashQuery(get: (k: string) => string | null | undefined): DashQuery {
  const tab = TABS.find((t) => t.value === get("status"))?.value ?? "all";
  const sort = SORTS.find((s) => s.value === get("sort"))?.value ?? "created_desc";
  const page = Math.max(1, Math.floor(Number(get("page")) || 1));
  return { tab, q: (get("q") ?? "").slice(0, 200), tag: (get("tag") ?? "").slice(0, 60), sort, page };
}

/** Parametrii din URL-ul aplicației (doar valorile non-implicite). */
export function urlParams(q: DashQuery) {
  const p = new URLSearchParams();
  if (q.tab !== "all") p.set("status", q.tab);
  if (q.q) p.set("q", q.q);
  if (q.tag) p.set("tag", q.tag);
  if (q.sort !== "created_desc") p.set("sort", q.sort);
  if (q.page > 1) p.set("page", String(q.page));
  return p;
}

function apiParams(q: DashQuery) {
  const p = new URLSearchParams();
  const statuses = TABS.find((t) => t.value === q.tab)!.statuses;
  if (statuses) p.set("status", statuses);
  if (q.q) p.set("q", q.q);
  if (q.tag) p.set("tag", q.tag);
  p.set("sort", q.sort);
  p.set("page", String(q.page));
  p.set("pageSize", String(PAGE_SIZE));
  return p;
}

export function dashKey(q: DashQuery) {
  return urlParams(q).toString();
}

export function apiParamsOf(q: DashQuery) {
  return apiParams(q);
}
