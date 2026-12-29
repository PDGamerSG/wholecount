import { STATEMENT_PEPPER, deriveKey } from "@/engine/tax-statement";

interface Section {
  title: string;
  src: string;
  from: string;
  rows: Record<string, string | number>[];
}

/** Builds a made-up file in the layout the tax department uses. */
export function statementFile(sections: Section[]) {
  const element = (s: Section) => {
    const labels = Object.keys(s.rows[0]);
    return {
      title: s.title,
      l1Src: s.src,
      l1: { columnLabel: [{ name: "Information Description" }, { name: "Information Source" }], columnData: [[s.title, s.from]] },
      l2: { columnLabel: labels.map((name) => ({ name })), columnData: s.rows.map((r) => labels.map((l) => r[l])) },
    };
  };
  return {
    metadata: { jsonVersion: "15.0.0" },
    partB: { sections: [{ title: "Part B", elements: sections.map(element) }] },
  };
}

const hex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, "0")).join("");

/** Test-only inverse of opening a file. */
export async function lockStatement(file: object, pan: string, ddmmyyyy: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(16));
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await deriveKey(pan.toLowerCase() + STATEMENT_PEPPER + ddmmyyyy, salt, "encrypt");
  const body = await crypto.subtle.encrypt({ name: "AES-CBC", iv }, key, new TextEncoder().encode(JSON.stringify(file)));
  return hex(iv) + hex(salt) + Buffer.from(body).toString("base64");
}
