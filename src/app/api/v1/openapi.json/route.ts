import { NextResponse } from "next/server";

export async function GET() {
  const spec = {
    openapi: "3.1.0",
    info: {
      title: "Votum API",
      version: "1.0.0",
      description:
        "API pentru semnătură electronică simplă (SES). Agent-first: creează envelope, primește signUrl, urmărește status, descarcă PDF sigilat.",
      "x-votum-legal": {
        framework: ["eIDAS Regulation (EU) 910/2014", "Legea 214/2024"],
        signatureLevel: "simple_electronic_signature",
      },
    },
    servers: [{ url: "/api/v1" }],
    components: {
      securitySchemes: {
        ApiKeyAuth: {
          type: "http",
          scheme: "bearer",
          description: "Cheie API: votum_live_…",
        },
      },
    },
    security: [{ ApiKeyAuth: [] }],
    paths: {
      "/envelopes": {
        get: {
          summary: "Listează envelope-urile",
          operationId: "listEnvelopes",
          responses: { "200": { description: "OK" } },
        },
        post: {
          summary: "Creează și opțional trimite un envelope",
          operationId: "createEnvelope",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["title", "fileName", "fileBase64", "signers"],
                  properties: {
                    title: { type: "string" },
                    fileName: { type: "string" },
                    fileBase64: { type: "string" },
                    message: { type: "string" },
                    send: { type: "boolean", default: true },
                    signers: {
                      type: "array",
                      items: {
                        type: "object",
                        required: ["name", "email"],
                        properties: {
                          name: { type: "string" },
                          email: { type: "string" },
                        },
                      },
                    },
                    fields: {
                      type: "array",
                      items: {
                        type: "object",
                        properties: {
                          signerEmail: { type: "string" },
                          type: {
                            type: "string",
                            enum: ["signature", "date", "text", "initials"],
                          },
                          page: { type: "integer" },
                          x: { type: "number" },
                          y: { type: "number" },
                          width: { type: "number" },
                          height: { type: "number" },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
          responses: { "201": { description: "Created" } },
        },
      },
      "/envelopes/{id}": {
        get: {
          summary: "Detalii envelope",
          operationId: "getEnvelope",
          parameters: [
            { name: "id", in: "path", required: true, schema: { type: "string" } },
          ],
          responses: { "200": { description: "OK" } },
        },
      },
      "/envelopes/{id}/audit": {
        get: {
          summary: "Jurnal de audit înlănțuit",
          operationId: "getEnvelopeAudit",
          parameters: [
            { name: "id", in: "path", required: true, schema: { type: "string" } },
          ],
          responses: { "200": { description: "OK" } },
        },
      },
      "/envelopes/{id}/download": {
        get: {
          summary: "Descarcă PDF-ul sigilat",
          operationId: "downloadSealedPdf",
          parameters: [
            { name: "id", in: "path", required: true, schema: { type: "string" } },
          ],
          responses: { "200": { description: "PDF" } },
        },
      },
    },
  };
  return NextResponse.json(spec);
}
