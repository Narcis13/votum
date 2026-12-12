import { SignHeader, StateCard, AboutLine } from "@/components/sign/shell";

export default function SignNotFound() {
  return (
    <div className="flex min-h-dvh flex-col text-[15px]">
      <SignHeader />
      <StateCard testId="state-invalid">
        <div>
          <p className="eyebrow">Link indisponibil</p>
          <h1 className="mt-2 text-[26px] font-bold leading-tight tracking-[-0.02em] text-balance">
            Linkul de semnare nu mai funcționează
          </h1>
        </div>
        <p className="text-[16px] leading-relaxed">Se întâmplă de obicei din unul dintre motivele acestea:</p>
        <ul className="flex list-disc flex-col gap-2 pl-5 text-[16px] leading-relaxed">
          <li>linkul a fost copiat incomplet din mesaj — deschide-l din nou direct din email sau SMS;</li>
          <li>expeditorul ți-a trimis între timp un link nou, iar acesta a fost înlocuit;</li>
          <li>cererea de semnare a fost ștearsă.</li>
        </ul>
        <p className="text-[16px] leading-relaxed text-muted">
          Dacă tot nu merge, roagă persoana care ți-a trimis documentul să ți-l retrimită.
        </p>
        <div className="divider mt-2" />
        <AboutLine />
      </StateCard>
    </div>
  );
}
