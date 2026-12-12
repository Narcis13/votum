import { cx } from "./cx";

export const PASSWORD_MIN = 8;

export type PasswordCheck = { id: string; label: string; ok: boolean };

/** Cerințele minime (aceleași pe client la înregistrare, resetare și schimbarea parolei). */
export function passwordChecks(password: string, email?: string): PasswordCheck[] {
  const local = email?.split("@")[0]?.toLowerCase() ?? "";
  return [
    { id: "len", label: `Cel puțin ${PASSWORD_MIN} caractere`, ok: password.length >= PASSWORD_MIN },
    { id: "mix", label: "Litere și cifre", ok: /\p{L}/u.test(password) && /\d/.test(password) },
    {
      id: "email",
      label: "Diferită de adresa de email",
      ok: password.length > 0 && !(local.length >= 3 && password.toLowerCase().includes(local)),
    },
  ];
}

/** Scor 0–4: lungime, varietate de caractere. */
export function passwordScore(password: string): number {
  if (!password) return 0;
  let s = 0;
  if (password.length >= PASSWORD_MIN) s++;
  if (password.length >= 12) s++;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) s++;
  if (/\d/.test(password) && /[^\p{L}\d]/u.test(password)) s++;
  if (password.length < PASSWORD_MIN) s = Math.min(s, 1);
  return Math.max(1, s);
}

export function passwordValid(password: string, email?: string) {
  return passwordChecks(password, email).every((c) => c.ok);
}

const LABELS = ["", "Slabă", "Acceptabilă", "Bună", "Puternică"];
const COLORS = ["", "bg-danger", "bg-warn", "bg-accent", "bg-ok"];

export type PasswordStrengthProps = {
  password: string;
  email?: string;
  id?: string;
  className?: string;
};

/** Indicator live: 4 segmente + cerințele cu ✓ / ○. */
export function PasswordStrength({ password, email, id, className }: PasswordStrengthProps) {
  const score = passwordScore(password);
  const checks = passwordChecks(password, email);
  return (
    <div id={id} className={cx("flex flex-col gap-2", className)}>
      <div className="flex items-center gap-3">
        <div className="flex flex-1 gap-1" aria-hidden>
          {[1, 2, 3, 4].map((i) => (
            <span
              key={i}
              className={cx("h-1 flex-1 rounded-full transition-colors duration-[120ms]", i <= score ? COLORS[score] : "bg-hover")}
            />
          ))}
        </div>
        <span className="w-20 flex-none text-right text-xs text-muted" aria-live="polite">
          {password ? LABELS[score] : ""}
        </span>
      </div>
      <ul className="flex flex-col gap-0.5 text-xs">
        {checks.map((c) => (
          <li key={c.id} className={cx("flex items-baseline gap-2", c.ok ? "text-muted" : "text-faint")}>
            <span aria-hidden className={cx("w-3 flex-none text-center", c.ok ? "text-ok" : "")}>
              {c.ok ? "✓" : "○"}
            </span>
            <span>
              {c.label}
              <span className="sr-only">{c.ok ? " — îndeplinit" : " — neîndeplinit"}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
