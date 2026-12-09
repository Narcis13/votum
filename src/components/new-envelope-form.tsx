"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";

export function NewEnvelopeForm() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [signUrl, setSignUrl] = useState("");

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setError("");
    setSignUrl("");
    const form = e.currentTarget;
    const fd = new FormData(form);
    const file = fd.get("file");
    if (!(file instanceof File) || file.size === 0) {
      // Try sample
      const sample = await fetch("/sample-contract.pdf");
      if (!sample.ok) {
        setError("Încarcă un PDF sau generează sample-ul.");
        setLoading(false);
        return;
      }
      const blob = await sample.blob();
      fd.set("file", new File([blob], "sample-contract.pdf", { type: "application/pdf" }));
    }

    fd.set(
      "signers",
      JSON.stringify([
        {
          name: String(fd.get("signerName") || ""),
          email: String(fd.get("signerEmail") || ""),
        },
      ]),
    );
    fd.set("send", "true");

    const res = await fetch("/api/v1/envelopes", {
      method: "POST",
      body: fd,
    });
    const data = await res.json();
    setLoading(false);
    if (!res.ok) {
      setError(data.error || "Nu am putut crea cererea");
      return;
    }
    setSignUrl(data.signers?.[0]?.signUrl || "");
    setTimeout(() => router.push(`/app/envelopes/${data.id}`), 900);
  }

  return (
    <form onSubmit={onSubmit} className="surface mt-8 space-y-5 rounded-3xl p-6">
      <label className="block text-sm">
        <span className="mb-1.5 block text-muted">Titlu</span>
        <input
          name="title"
          required
          defaultValue="Contract de prestări servicii"
          className="focus-ring w-full rounded-2xl border border-line bg-white px-4 py-3"
        />
      </label>

      <label className="block text-sm">
        <span className="mb-1.5 block text-muted">PDF</span>
        <input
          name="file"
          type="file"
          accept="application/pdf"
          className="focus-ring w-full rounded-2xl border border-line bg-white px-4 py-3 file:mr-3 file:rounded-full file:border-0 file:bg-mist file:px-3 file:py-1.5"
        />
        <span className="mt-1.5 block text-xs text-muted">
          Opțional — dacă lași gol, folosim contractul demo.
        </span>
      </label>

      <div className="grid gap-4 md:grid-cols-2">
        <label className="block text-sm">
          <span className="mb-1.5 block text-muted">Nume semnatar</span>
          <input
            name="signerName"
            required
            defaultValue="Maria Popescu"
            className="focus-ring w-full rounded-2xl border border-line bg-white px-4 py-3"
          />
        </label>
        <label className="block text-sm">
          <span className="mb-1.5 block text-muted">Email semnatar</span>
          <input
            name="signerEmail"
            type="email"
            required
            defaultValue="maria@exemplu.ro"
            className="focus-ring w-full rounded-2xl border border-line bg-white px-4 py-3"
          />
        </label>
      </div>

      <label className="block text-sm">
        <span className="mb-1.5 block text-muted">Mesaj (opțional)</span>
        <textarea
          name="message"
          rows={3}
          placeholder="Te rog semnează până vineri."
          className="focus-ring w-full rounded-2xl border border-line bg-white px-4 py-3"
        />
      </label>

      {error ? <p className="text-sm text-seal">{error}</p> : null}
      {signUrl ? (
        <div className="rounded-2xl border border-ok/30 bg-emerald-50 px-4 py-3 text-sm text-ok">
          Link de semnare:{" "}
          <a className="underline" href={signUrl}>
            {signUrl}
          </a>
        </div>
      ) : null}

      <button
        disabled={loading}
        className="btn-primary focus-ring w-full px-4 py-3.5 disabled:opacity-60"
      >
        {loading ? "Se trimite…" : "Trimite la semnat"}
      </button>
    </form>
  );
}
