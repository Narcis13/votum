"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { Logo } from "@/components/brand";

export default function LoginPage() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setError("");
    const fd = new FormData(e.currentTarget);
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: fd.get("email"),
        password: fd.get("password"),
      }),
    });
    const data = await res.json();
    setLoading(false);
    if (!res.ok) {
      setError(data.error || "Autentificare eșuată");
      return;
    }
    router.push("/app");
  }

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-5 py-12">
      <Logo />
      <h1 className="font-display mt-10 text-4xl">Bine ai revenit</h1>
      <p className="mt-2 text-muted">Intră și trimite următorul document.</p>
      <form onSubmit={onSubmit} className="surface mt-8 space-y-4 rounded-3xl p-6">
        <label className="block text-sm">
          <span className="mb-1.5 block text-muted">Email</span>
          <input
            name="email"
            type="email"
            required
            defaultValue="demo@votum.app"
            className="focus-ring w-full rounded-2xl border border-line bg-white px-4 py-3"
          />
        </label>
        <label className="block text-sm">
          <span className="mb-1.5 block text-muted">Parolă</span>
          <input
            name="password"
            type="password"
            required
            defaultValue="demo1234"
            className="focus-ring w-full rounded-2xl border border-line bg-white px-4 py-3"
          />
        </label>
        {error ? <p className="text-sm text-seal">{error}</p> : null}
        <button
          disabled={loading}
          className="btn-primary focus-ring w-full px-4 py-3 disabled:opacity-60"
        >
          {loading ? "Se autentifică…" : "Intră în Votum"}
        </button>
      </form>
      <p className="mt-5 text-sm text-muted">
        Nu ai cont?{" "}
        <Link href="/signup" className="font-medium text-accent">
          Creează unul
        </Link>
      </p>
    </div>
  );
}
