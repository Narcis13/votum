import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({
    name: "Votum",
    description:
      "Platformă de semnătură electronică simplă (SES) conform eIDAS și Legii 214/2024. API-first pentru agenți AI.",
    version: "1.0.0",
    documentation: "/docs/api",
    openapi: "/api/v1/openapi.json",
    authentication: {
      type: "bearer",
      header: "Authorization",
      format: "Bearer votum_live_…",
    },
    capabilities: [
      "create_signature_envelope",
      "list_envelopes",
      "get_audit_trail",
      "download_sealed_pdf",
    ],
    preferredWorkflow: [
      "POST /api/v1/envelopes with PDF base64 and signers",
      "Give human the returned signUrl (or embed it)",
      "Poll GET /api/v1/envelopes/{id} until status=completed",
      "GET /api/v1/envelopes/{id}/download",
    ],
    legal: {
      signatureType: "simple_electronic_signature",
      references: [
        "Regulation (EU) No 910/2014 (eIDAS)",
        "Romanian Law 214/2024",
      ],
    },
  });
}
