type LegalBlock =
  | { type: "paragraph"; text: string }
  | { type: "list"; items: string[] }
  | { type: "table"; headers: string[]; rows: string[][] };

export type LegalDocument = {
  title: string;
  intro: string[];
  sections: { id: string; title: string; blocks: LegalBlock[] }[];
};
