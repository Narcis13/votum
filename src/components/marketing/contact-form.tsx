"use client";

import Link from "next/link";
import { useId, useRef, useState, type FormEvent } from "react";

type Status = "idle" | "sending" | "sent" | "error";

const SUBJECTS: Array<[string, string]> = [
  ["general", "Întrebare generală"],
  ["vanzari", "Vânzări"],
  ["enterprise", "Ofertă Enterprise"],
  ["suport", "Suport"],
  ["parteneriat", "Parteneriat"],
  ["juridic", "Juridic / date personale"],
];

export function ContactForm({ defaultSubject = "general", fallbackEmail }: { defaultSubject?: string; fallbackEmail: string }) {
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const formRef = useRef<HTMLFormElement>(null);
  const base = useId();
  const fid = (n: string) => `${base}-${n}`;

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const payload = {
      name: String(fd.get("name") || ""),
      email: String(fd.get("email") || ""),
      company: String(fd.get("company") || ""),
      subject: String(fd.get("subject") || "general"),
      message: String(fd.get("message") || ""),
      consent: fd.get("consent") === "on",
      website: String(fd.get("website") || ""),
    };
    setStatus("sending");
    setError(null);
    setFields({});
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; fields?: Record<string, string> };
      if (!res.ok) {
        setStatus("error");
        setError(data.error || "Mesajul nu a putut fi trimis.");
        setFields(data.fields || {});
        const first = data.fields ? Object.keys(data.fields)[0] : null;
        if (first) formRef.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
        return;
      }
      setStatus("sent");
    } catch {
      setStatus("error");
      setError(`Nu am putut contacta serverul. Scrie-ne direct la ${fallbackEmail}.`);
    }
  }

  if (status === "sent") {
    return (
      <div role="status" className="rounded-lg border border-[color-mix(in_srgb,var(--ok)_40%,transparent)] bg-ok-fill p-6" data-testid="contact-success">
        <p className="text-[20px] font-extrabold tracking-[-0.01em] text-ok">✓ Mesaj trimis</p>
        <p className="mt-2 text-[15px] text-text">Mulțumim. Îți răspundem pe adresa de email pe care ne-ai lăsat-o.</p>
        <button type="button" className="btn mk-btn mt-5" onClick={() => setStatus("idle")}>
          Trimite alt mesaj
        </button>
      </div>
    );
  }

  const err = (n: string) =>
    fields[n] ? (
      <p id={fid(`${n}-err`)} className="field-error !text-[13px]">
        {fields[n]}
      </p>
    ) : null;
  const aria = (n: string) => ({
    "aria-invalid": fields[n] ? true : undefined,
    "aria-describedby": fields[n] ? fid(`${n}-err`) : undefined,
  });

  return (
    <form ref={formRef} onSubmit={onSubmit} noValidate className="grid gap-5" aria-describedby={error ? fid("err") : undefined}>
      {error ? (
        <p id={fid("err")} role="alert" className="msg msg-error !text-[14px]" data-testid="contact-error">
          {error}
        </p>
      ) : null}

      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label htmlFor={fid("name")} className="label !text-[13px]">
            Nume
          </label>
          <input id={fid("name")} name="name" autoComplete="name" required className="input mk-input" {...aria("name")} />
          {err("name")}
        </div>
        <div>
          <label htmlFor={fid("email")} className="label !text-[13px]">
            Email
          </label>
          <input id={fid("email")} name="email" type="email" autoComplete="email" required className="input mk-input" {...aria("email")} />
          {err("email")}
        </div>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label htmlFor={fid("company")} className="label !text-[13px]">
            Firmă <span className="font-normal text-faint">(opțional)</span>
          </label>
          <input id={fid("company")} name="company" autoComplete="organization" className="input mk-input" {...aria("company")} />
          {err("company")}
        </div>
        <div>
          <label htmlFor={fid("subject")} className="label !text-[13px]">
            Subiect
          </label>
          <select id={fid("subject")} name="subject" defaultValue={defaultSubject} className="select mk-input">
            {SUBJECTS.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <label htmlFor={fid("message")} className="label !text-[13px]">
          Mesaj
        </label>
        <textarea id={fid("message")} name="message" rows={6} required className="textarea mk-input" {...aria("message")} />
        {err("message")}
      </div>

      {/* Câmp-capcană pentru boți: ascuns vizual și pentru cititoarele de ecran. */}
      <div aria-hidden className="absolute left-[-10000px] top-auto h-px w-px overflow-hidden">
        <label htmlFor={fid("website")}>Nu completa acest câmp</label>
        <input id={fid("website")} name="website" tabIndex={-1} autoComplete="off" />
      </div>

      <div>
        <label htmlFor={fid("consent")} className="flex cursor-pointer items-start gap-3 text-[14px] text-muted">
          <input id={fid("consent")} name="consent" type="checkbox" className="checkbox mt-[3px]" {...aria("consent")} />
          <span>
            Sunt de acord ca DeAcord să folosească datele din acest formular ca să-mi răspundă, conform{" "}
            <Link href="/confidentialitate" className="mk-link">
              politicii de confidențialitate
            </Link>
            .
          </span>
        </label>
        {err("consent")}
      </div>

      <div className="flex flex-wrap items-center gap-4">
        <button type="submit" className="btn btn-primary mk-btn" disabled={status === "sending"}>
          {status === "sending" ? "Se trimite…" : "Trimite mesajul"}
        </button>
        <p className="text-[13px] text-faint">Sau direct la {fallbackEmail}</p>
      </div>
    </form>
  );
}
