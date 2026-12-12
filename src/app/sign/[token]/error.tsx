"use client";

import { SignHeader, StateCard } from "@/components/sign/shell";

export default function SignError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="flex min-h-dvh flex-col text-[15px]">
      <SignHeader />
      <StateCard testId="state-error">
        <div>
          <p className="eyebrow">Eroare temporară</p>
          <h1 className="mt-2 text-[26px] font-bold leading-tight tracking-[-0.02em]">Nu am putut încărca documentul</h1>
        </div>
        <p className="text-[16px] leading-relaxed">
          Problema e la noi, nu la tine. Nimic din ce ai completat nu s-a pierdut. Încearcă din nou peste câteva momente.
        </p>
        <button type="button" className="btn btn-primary btn-xl h-12" onClick={() => reset()}>
          Încearcă din nou
        </button>
      </StateCard>
    </div>
  );
}
