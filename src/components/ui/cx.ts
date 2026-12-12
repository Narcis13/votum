/** Concatenează clase, ignorând valorile falsy. */
export function cx(...parts: Array<string | false | null | undefined | 0 | 0n>): string {
  return parts.filter(Boolean).join(" ");
}

/** Tonurile semantice comune ale kitului. */
export type Tone = "neutral" | "accent" | "ok" | "warn" | "danger" | "pillar";
