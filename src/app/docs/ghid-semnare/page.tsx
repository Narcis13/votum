import Link from "next/link";
import { DocsHeader } from "@/components/docs-nav";

export default function GhidSemnarePage() {
  return (
    <div className="mx-auto max-w-3xl px-5 py-10 md:px-8">
      <DocsHeader active="/docs/ghid-semnare" />

      <p className="text-xs font-medium uppercase tracking-[0.14em] text-muted">
        Ghid practic
      </p>
      <h1 className="font-display mt-3 text-5xl tracking-tight">
        Procesul de semnare și verificare
      </h1>
      <p className="mt-4 text-lg leading-relaxed text-muted">
        Cum funcționează semnătura electronică simplă în Votum, ce dovezi
        rămân și cum poți verifica un document semnat — din UI, din PDF sau
        prin API.
      </p>

      <nav className="surface mt-8 rounded-3xl p-5 text-sm">
        <p className="font-medium text-ink">Pe această pagină</p>
        <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-muted">
          <li>
            <a href="#ce-este" className="hover:text-ink">
              Ce tip de semnătură este
            </a>
          </li>
          <li>
            <a href="#pasi" className="hover:text-ink">
              Pașii procesului
            </a>
          </li>
          <li>
            <a href="#dovezi" className="hover:text-ink">
              Dovezile rămase
            </a>
          </li>
          <li>
            <a href="#verificare" className="hover:text-ink">
              Cum verifici
            </a>
          </li>
          <li>
            <a href="#checklist" className="hover:text-ink">
              Checklist
            </a>
          </li>
        </ol>
      </nav>

      <section id="ce-este" className="mt-14 scroll-mt-8">
        <h2 className="font-display text-3xl tracking-tight">
          1. Ce presupune semnătura în Votum
        </h2>
        <p className="mt-4 leading-relaxed text-ink-soft">
          Votum aplică o{" "}
          <strong className="font-semibold text-ink">
            semnătură electronică simplă (SES)
          </strong>
          : date electronice asociate documentului, prin care semnatarul își
          exprimă acordul. Nu cere token, certificat calificat sau OTP.
        </p>
        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          {[
            ["SES", "Votum acum", "Desen / text + consimțământ + audit"],
            ["AES", "Nu încă", "Identificare mai solidă, tipic cu OTP"],
            ["QES", "Nu", "Certificat calificat (ONRC, ANAF, etc.)"],
          ].map(([k, s, d]) => (
            <div key={k} className="surface rounded-2xl p-4">
              <p className="font-mono text-xs text-accent">{k}</p>
              <p className="mt-1 text-sm font-semibold text-ink">{s}</p>
              <p className="mt-1 text-xs leading-relaxed text-muted">{d}</p>
            </div>
          ))}
        </div>
        <div className="surface mt-6 rounded-3xl p-5 text-sm leading-relaxed text-ink-soft">
          <p className="font-medium text-ink">Cadru legal (pe scurt)</p>
          <ul className="mt-3 list-disc space-y-2 pl-5">
            <li>
              <strong className="text-ink">eIDAS art. 3 pct. 10 / art. 25</strong>{" "}
              — definiția semnăturii electronice; nu poate fi refuzată ca
              probă doar pentru că e electronică sau necalificată.
            </li>
            <li>
              <strong className="text-ink">Legea 214/2024 art. 2, 3, 4</strong> —
              SES definită intern; toate tipurile produc efecte și pot fi
              probe; echivalența cu olografa pentru SES depinde de context
              (valoare mică, recunoaștere, acord între profesioniști).
            </li>
          </ul>
          <p className="mt-3 text-xs text-muted">
            Informativ — nu înlocuiește consultanța juridică pe un caz
            concret.
          </p>
        </div>
      </section>

      <section id="pasi" className="mt-14 scroll-mt-8">
        <h2 className="font-display text-3xl tracking-tight">
          2. Procesul, pas cu pas
        </h2>

        <div className="mt-6 space-y-4">
          {[
            {
              n: "A",
              t: "Expeditorul pregătește cererea",
              d: "Încarcă PDF-ul, adaugă semnatarii, trimite. Sistemul calculează hash-ul original (SHA-256), creează un envelope și generează câte un link unic /sign/{token} pentru fiecare semnatar.",
            },
            {
              n: "B",
              t: "Semnatarul deschide linkul",
              d: "Fără cont și fără instalare. La deschidere, evenimentul signer.viewed înregistrează timestamp, IP și user-agent. Statusul trece din pending în viewed.",
            },
            {
              n: "C",
              t: "Semnează cu consimțământ",
              d: "Alege desen pe ecran sau nume tastat, confirmă identitatea declarată și bifează consimțământul SES (eIDAS + Legea 214/2024). Fără bifă, semnarea este respinsă.",
            },
            {
              n: "D",
              t: "Votum sigilează documentul",
              d: "Când toți semnatarii au semnat, semnăturile sunt aplicate pe PDF, se adaugă pagina Certificat de semnare, se calculează sealedHash și statusul devine completed.",
            },
          ].map((step) => (
            <article key={step.n} className="surface rounded-3xl p-5">
              <p className="font-mono text-xs text-accent">Pasul {step.n}</p>
              <h3 className="mt-2 font-display text-2xl">{step.t}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">{step.d}</p>
            </article>
          ))}
        </div>

        <pre className="surface mt-6 overflow-x-auto rounded-3xl p-5 text-xs leading-relaxed text-ink-soft md:text-sm">
{`[Expeditor / Agent]
        │  upload PDF + signers
        ▼
   envelope (sent) ──signUrl──▶ [Semnatar]
                                      │
                         viewed ──▶ signed (+ consent)
                                      │
                                      ▼
                         seal PDF + certificat + sealedHash
                                      │
                                      ▼
                           envelope (completed)`}
        </pre>
      </section>

      <section id="dovezi" className="mt-14 scroll-mt-8">
        <h2 className="font-display text-3xl tracking-tight">
          3. Ce dovezi rămân
        </h2>
        <p className="mt-4 leading-relaxed text-ink-soft">
          Puterea SES în practică stă în dovezile care o însoțesc — nu doar
          în traseul desenat pe ecran.
        </p>
        <div className="mt-6 overflow-hidden rounded-3xl border border-line">
          <table className="w-full text-left text-sm">
            <thead className="bg-white/80 text-muted">
              <tr>
                <th className="px-4 py-3 font-medium">Dovadă</th>
                <th className="px-4 py-3 font-medium">Unde</th>
              </tr>
            </thead>
            <tbody className="bg-white/50">
              {[
                ["documentHash (SHA-256)", "Detalii envelope / API"],
                ["sealedHash (SHA-256)", "Detalii envelope / API"],
                ["Jurnal audit înlănțuit", "UI + GET …/audit"],
                ["IP + user-agent", "Evenimente / semnatar"],
                ["Consimțământ explicit", "Înregistrat la semnare"],
                ["Certificat de semnare", "Ultima pagină a PDF-ului"],
              ].map(([a, b]) => (
                <tr key={a} className="border-t border-line/80">
                  <td className="px-4 py-3 font-medium text-ink">{a}</td>
                  <td className="px-4 py-3 text-muted">{b}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-4 text-sm leading-relaxed text-muted">
          Fiecare eveniment de audit are{" "}
          <code className="rounded bg-white px-1.5 py-0.5 text-ink">
            hash = SHA-256(prevHash | payload)
          </code>
          . Dacă un eveniment din mijloc este alterat, lanțul se rupe.
        </p>
      </section>

      <section id="verificare" className="mt-14 scroll-mt-8">
        <h2 className="font-display text-3xl tracking-tight">
          4. Cum verifici un document semnat
        </h2>

        <h3 className="mt-6 text-lg font-semibold text-ink">În UI</h3>
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm leading-relaxed text-ink-soft">
          <li>
            Deschide{" "}
            <Link href="/app" className="text-accent underline">
              Documente
            </Link>{" "}
            și alege un envelope cu status <em>Finalizat</em>.
          </li>
          <li>
            Verifică semnatarii (`signed`), hash-ul original, hash-ul sigilat
            și jurnalul (`created → sent → viewed → signed → completed`).
          </li>
          <li>
            Descarcă PDF-ul și citește pagina{" "}
            <strong className="text-ink">Certificat de semnare</strong>.
          </li>
        </ol>

        <h3 className="mt-8 text-lg font-semibold text-ink">
          Prin recalcularea hash-ului
        </h3>
        <p className="mt-2 text-sm text-muted">
          Hash-ul fișierului descărcat trebuie să coincidă cu{" "}
          <code>sealedHash</code> din Votum. Orice diferență înseamnă că
          fișierul a fost modificat după sigilare.
        </p>
        <pre className="surface mt-3 overflow-x-auto rounded-2xl p-4 text-sm text-ink-soft">
{`shasum -a 256 votum-env_xxxxx.pdf`}
        </pre>

        <h3 className="mt-8 text-lg font-semibold text-ink">Prin API</h3>
        <pre className="surface mt-3 overflow-x-auto rounded-2xl p-4 text-xs leading-relaxed text-ink-soft md:text-sm">
{`curl -s -H "Authorization: Bearer $VOTUM_KEY" \\
  http://localhost:3000/api/v1/envelopes/{id}

curl -s -H "Authorization: Bearer $VOTUM_KEY" \\
  http://localhost:3000/api/v1/envelopes/{id}/audit

curl -L -o sealed.pdf -H "Authorization: Bearer $VOTUM_KEY" \\
  http://localhost:3000/api/v1/envelopes/{id}/download

shasum -a 256 sealed.pdf`}
        </pre>

        <div className="mt-8 grid gap-4 md:grid-cols-2">
          <div className="rounded-3xl border border-ok/25 bg-emerald-50/70 p-5 text-sm">
            <p className="font-semibold text-ok">Poți demonstra</p>
            <ul className="mt-2 list-disc space-y-1.5 pl-4 text-ink-soft">
              <li>ce versiune de PDF a fost semnată</li>
              <li>cine a confirmat numele și consimțământul</li>
              <li>când și de pe ce IP/UA</li>
              <li>că PDF-ul final nu a fost alterat</li>
            </ul>
          </div>
          <div className="rounded-3xl border border-seal/20 bg-red-50/50 p-5 text-sm">
            <p className="font-semibold text-seal">Nu poți afirma doar din SES</p>
            <ul className="mt-2 list-disc space-y-1.5 pl-4 text-ink-soft">
              <li>identitate verificată cu certificat calificat</li>
              <li>că e AES sau QES</li>
              <li>echivalență olografă automată în orice context</li>
            </ul>
          </div>
        </div>
      </section>

      <section id="checklist" className="mt-14 scroll-mt-8">
        <h2 className="font-display text-3xl tracking-tight">5. Checklist</h2>
        <div className="surface mt-6 space-y-5 rounded-3xl p-6 text-sm">
          <div>
            <p className="font-semibold text-ink">Înainte de trimitere</p>
            <ul className="mt-2 space-y-1 text-muted">
              <li>□ PDF-ul este versiunea finală</li>
              <li>□ Semnatarii (nume + email) sunt corecți</li>
              <li>□ Tipul de semnătură potrivit documentului (SES vs AES/QES)</li>
            </ul>
          </div>
          <div>
            <p className="font-semibold text-ink">La semnare</p>
            <ul className="mt-2 space-y-1 text-muted">
              <li>□ Document citit</li>
              <li>□ Nume confirmat</li>
              <li>□ Consimțământ bifat</li>
              <li>□ Semnătură aplicată (desen sau text)</li>
            </ul>
          </div>
          <div>
            <p className="font-semibold text-ink">La verificare</p>
            <ul className="mt-2 space-y-1 text-muted">
              <li>□ Status completed</li>
              <li>□ sealedHash = SHA-256 al fișierului</li>
              <li>□ Audit complet în ordine</li>
              <li>□ Certificat prezent în PDF</li>
            </ul>
          </div>
        </div>
      </section>

      <div className="mt-12 flex flex-wrap gap-3">
        <Link href="/app/new" className="btn-primary focus-ring px-5 py-3 text-sm">
          Încearcă pe un PDF
        </Link>
        <Link href="/docs/api" className="btn-ghost focus-ring px-5 py-3 text-sm">
          Vezi API-ul
        </Link>
      </div>

      <p className="mt-10 text-xs text-muted">
        Varianta markdown din repo:{" "}
        <code>docs/GHID-SEMNARE.md</code>
      </p>
    </div>
  );
}
