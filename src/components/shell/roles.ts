export type ShellRole = "owner" | "admin" | "member";

/** Etichetele rolurilor din organizație. */
export const ROLE_LABEL: Record<ShellRole, string> = {
  owner: "Proprietar",
  admin: "Administrator",
  member: "Membru",
};

export function roleLabel(role: string): string {
  return ROLE_LABEL[role as ShellRole] ?? role;
}
