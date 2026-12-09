"use client";

import { useEffect, useRef, useState } from "react";
import { Logo } from "@/components/brand";

type SessionPayload = {
  signer: { name: string; email: string; status: string };
  envelope: {
    id: string;
    title: string;
    status: string;
    message: string | null;
    fileName: string;
  };
  fields: Array<{ id: string; type: string }>;
  documentBase64: string;
};

export function SignClient({ token }: { token: string }) {
  const [data, setData] = useState<SessionPayload | null>(null);
  const [error, setError] = useState("");
  const [typedName, setTypedName] = useState("");
  const [consent, setConsent] = useState(false);
  const [mode, setMode] = useState<"draw" | "type">("draw");
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);

  useEffect(() => {
    let objectUrl: string | null = null;
    fetch(`/api/sign/${token}`)
      .then(async (r) => {
        if (!r.ok) throw new Error("Link invalid sau expirat");
        return r.json();
      })
      .then((payload: SessionPayload) => {
        setData(payload);
        setTypedName(payload.signer.name);
        if (payload.signer.status === "signed") setDone(true);
        const binary = atob(payload.documentBase64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
        objectUrl = URL.createObjectURL(
          new Blob([bytes], { type: "application/pdf" }),
        );
        setPdfUrl(objectUrl);
      })
      .catch((e) => setError(e.message));
    return () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [token]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.scale(dpr, dpr);
    ctx.lineWidth = 2.2;
    ctx.lineCap = "round";
    ctx.strokeStyle = "#0b1220";
  }, [data, mode]);

  function pos(e: React.PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  function onPointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    drawing.current = true;
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    const p = pos(e);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
  }

  function onPointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawing.current) return;
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    const p = pos(e);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
  }

  function onPointerUp() {
    drawing.current = false;
  }

  function clearCanvas() {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  }

  async function submit() {
    if (!consent) {
      setError("Bifează consimțământul pentru a semna.");
      return;
    }
    if (!typedName.trim()) {
      setError("Numele semnat este obligatoriu.");
      return;
    }
    setLoading(true);
    setError("");
    let signaturePng: string | null = null;
    if (mode === "draw" && canvasRef.current) {
      signaturePng = canvasRef.current.toDataURL("image/png");
    }
    const res = await fetch(`/api/sign/${token}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ typedName, signaturePng, consent }),
    });
    const body = await res.json();
    setLoading(false);
    if (!res.ok) {
      setError(body.error || "Semnarea a eșuat");
      return;
    }
    setDone(true);
  }

  if (error && !data) {
    return (
      <div className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-5">
        <Logo />
        <p className="mt-8 text-seal">{error}</p>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-5 text-muted">
        Se încarcă documentul…
      </div>
    );
  }

  if (done) {
    return (
      <div className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-5">
        <Logo />
        <div className="surface mt-8 rounded-3xl p-8 text-center">
          <span className="stamp mx-auto">Semnat</span>
          <h1 className="font-display mt-6 text-4xl">Gata.</h1>
          <p className="mt-3 text-muted">
            Ai semnat electronic „{data.envelope.title}”. Expeditorul primește
            documentul sigilat și jurnalul de audit.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto min-h-screen max-w-5xl px-5 py-8 md:px-8">
      <div className="flex items-center justify-between gap-4">
        <Logo />
        <p className="text-sm text-muted">Semnare fără cont</p>
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
        <section className="surface rounded-3xl p-5 md:p-6">
          <p className="text-xs uppercase tracking-[0.14em] text-muted">
            Document
          </p>
          <h1 className="font-display mt-2 text-3xl">{data.envelope.title}</h1>
          {data.envelope.message ? (
            <p className="mt-3 rounded-2xl bg-[#f7f8fb] px-4 py-3 text-sm text-ink-soft">
              {data.envelope.message}
            </p>
          ) : null}
          {pdfUrl ? (
            <iframe
              title="Document PDF"
              className="mt-5 h-[62vh] w-full rounded-2xl border border-line bg-white"
              src={pdfUrl}
            />
          ) : (
            <div className="mt-5 flex h-[62vh] items-center justify-center rounded-2xl border border-line bg-white text-muted">
              Se încarcă PDF-ul…
            </div>
          )}
        </section>

        <section className="surface h-fit rounded-3xl p-5 md:p-6">
          <h2 className="font-display text-2xl">Semnează aici</h2>
          <p className="mt-2 text-sm text-muted">
            Salut, {data.signer.name}. Alege desen sau text.
          </p>

          <div className="mt-4 flex gap-2">
            <button
              type="button"
              onClick={() => setMode("draw")}
              className={`rounded-full px-3 py-1.5 text-sm ${mode === "draw" ? "bg-ink text-white" : "bg-mist text-ink-soft"}`}
            >
              Desenez
            </button>
            <button
              type="button"
              onClick={() => setMode("type")}
              className={`rounded-full px-3 py-1.5 text-sm ${mode === "type" ? "bg-ink text-white" : "bg-mist text-ink-soft"}`}
            >
              Tastez
            </button>
          </div>

          {mode === "draw" ? (
            <div className="mt-4">
              <canvas
                ref={canvasRef}
                className="h-40 w-full touch-none rounded-2xl border border-dashed border-accent/40 bg-white"
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerLeave={onPointerUp}
              />
              <button
                type="button"
                onClick={clearCanvas}
                className="mt-2 text-xs text-muted underline"
              >
                Șterge semnătura
              </button>
            </div>
          ) : (
            <div className="mt-4 rounded-2xl border border-line bg-white px-4 py-8 text-center">
              <p className="font-display text-3xl italic text-ink">
                {typedName || "Numele tău"}
              </p>
            </div>
          )}

          <label className="mt-4 block text-sm">
            <span className="mb-1.5 block text-muted">Nume confirmat</span>
            <input
              value={typedName}
              onChange={(e) => setTypedName(e.target.value)}
              className="focus-ring w-full rounded-2xl border border-line bg-white px-4 py-3"
            />
          </label>

          <label className="mt-4 flex items-start gap-3 text-sm leading-relaxed text-ink-soft">
            <input
              type="checkbox"
              className="mt-1"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
            />
            <span>
              Confirm că am citit documentul și îl semnez electronic cu
              semnătură electronică simplă, conform eIDAS și Legii 214/2024.
            </span>
          </label>

          {error ? <p className="mt-3 text-sm text-seal">{error}</p> : null}

          <button
            type="button"
            disabled={loading}
            onClick={submit}
            className="btn-primary focus-ring mt-5 w-full px-4 py-3.5 disabled:opacity-60"
          >
            {loading ? "Se semnează…" : "Semnează documentul"}
          </button>
        </section>
      </div>
    </div>
  );
}
