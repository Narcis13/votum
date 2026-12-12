/** Date fictive, consecvente între mockup-uri. Nicio persoană sau firmă reală. */
export const DEMO = {
  doc: "Contract de prestări servicii nr. 128/2026",
  docShort: "Contract prestări servicii 128",
  file: "contract-prestari-128.pdf",
  sealedFile: "contract-prestari-128-semnat.pdf",
  sender: { name: "Mihai Popescu", company: "Atelier Nord SRL", email: "mihai@ateliernord.ro" },
  signer: { name: "Ana Ionescu", company: "Livada Verde SRL", phone: "+40 7•• ••• 482", email: "ana@livadaverde.ro" },
  cc: { name: "Radu Marin", role: "contabil" },
  date: "12.12.2026",
  hashOriginal: "9f2c4b1e07a3d58c6e21f0b9a4d7c3e8512f6a0b9c8d7e6f5a4b3c2d1e0f9e41a",
  hashSealed: "3b7e19a0c45f2d886e1b0c9f7a62d4e5c3b2a1f0e9d8c7b6a5f4e3d2c1b0a9f8",
} as const;

export function shortHash(h: string, n = 6) {
  return `${h.slice(0, n)}…${h.slice(-4)}`;
}
