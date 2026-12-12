import { appUrl } from "@/lib/paths";
import { WEBHOOK_EVENTS } from "@/lib/webhooks";

/** GET /.well-known/agent.json — descriere pentru agenți AI (descoperire automată). */
export async function GET() {
  const base = appUrl();
  return Response.json(
    {
      name: "DeAcord",
      description:
        "Semnătură electronică pentru firmele din România: plicuri cu unul sau mai mulți semnatari, șabloane, trimitere în masă, sigiliu PAdES și jurnal de audit. Semnătură electronică simplă și avansată (OTP), conform eIDAS (Reg. UE 910/2014) și Legii 214/2024. Nu oferă semnătură calificată (QES).",
      version: "1.0.0",
      url: base,
      language: "ro",
      documentation: `${base}/docs/api`,
      openapi: `${base}/api/v1/openapi.json`,
      llms: `${base}/llms.txt`,
      apiBase: `${base}/api/v1`,
      authentication: {
        type: "bearer",
        header: "Authorization",
        format: "Bearer deacord_live_…",
        testFormat: "Bearer deacord_test_… (plicuri de test: fără mesaje facturate, PDF cu filigran TEST)",
        obtain: "Setări → API în aplicație (planul Pro). Cheia se afișează o singură dată.",
      },
      capabilities: [
        "create_signature_envelope",
        "send_from_template",
        "bulk_send_from_csv",
        "list_envelopes",
        "remind_signers",
        "void_envelope",
        "get_audit_trail",
        "download_sealed_pdf",
        "verify_signed_pdf",
        "webhooks",
      ],
      preferredWorkflow: [
        "POST /api/v1/envelopes cu documents[{fileName, contentBase64}], signers[{name, email|phone}], fields opțional și send:true",
        "Sau: POST /api/v1/templates/{id}/send cu signers[{role, name, email|phone}]",
        "Răspunsul (201) este detaliul plicului: dă omului signers[].signUrl (sau încorporează-l într-un iframe)",
        "Așteaptă webhook-ul envelope.completed sau interoghează GET /api/v1/envelopes/{id} până la status=completed",
        "GET /api/v1/envelopes/{id}/download pentru PDF-ul sigilat",
      ],
      conventions: {
        errors: "{ error: string (română), code?: string }; 402 + upgrade:true = limită de plan",
        fieldCoordinates: "procente 0–100 din pagină, originea stânga-sus; paginile încep de la 1",
        phoneFormat: "E.164 (+40722123456); 07… este acceptat și normalizat",
        documents: "JSON: documents[{ fileName, contentBase64 }] (data URL acceptat) sau multipart: files (repetat) + data (JSON)",
        planLimits: "402 { code: plan_limit, upgrade: true, limit } — ex. envelopesPerMonth, signingOrder, advancedSignature, smsWhatsapp, api",
        testKeys: "deacord_test_… creează plicuri în mod test (nefacturate, filigran TEST)",
      },
      webhooks: {
        events: WEBHOOK_EVENTS,
        signatureHeader: "X-DeAcord-Signature: t=<unix>,v1=<hex HMAC-SHA256(secret, `${t}.${body}`)>",
        payload: "{ id, type, createdAt, data: { envelope{ id, title, status, … , sealedHash }, signer|null, signers[], reason|null, links{ api, app, download|null } } }",
        retries: "1, 5, 30, 120, 720 minute; maximum 6 încercări; orice 2xx confirmă",
      },
      legal: {
        signatureTypes: ["simple_electronic_signature", "advanced_electronic_signature_otp"],
        references: ["Regulamentul (UE) nr. 910/2014 (eIDAS)", "Legea nr. 214/2024"],
      },
    },
    { headers: { "Cache-Control": "public, max-age=3600" } },
  );
}
