import { expect, test } from "vitest";
import { POST } from "@/app/api/check/route";
import { mehtaFamily } from "@/data/mehta-family";

const ask = (body: unknown) => POST(new Request("http://test/api/check", { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body) }));

test("returns the viewer's own findings and only a status for everyone else", async () => {
  const res = await ask({ viewerId: "mum", family: mehtaFamily });
  expect(res.status).toBe(200);
  expect(res.headers.get("cache-control")).toBe("no-store");
  const { people } = await res.json();
  const of = (id: string) => people.find((p: { personId: string }) => p.personId === id);
  expect(of("mum").findings.length).toBeGreaterThan(0);
  expect(of("dad")).toMatchObject({ hidden: true, toLookAt: 2, findings: [] });
  expect(JSON.stringify(of("dad"))).not.toMatch(/Cosmos|State Bank/);
});

test("a shared finding reaches only the person it was shared with", async () => {
  const shares = [{ findingId: "dad:account:2025:deposit:sbi", withId: "asha" }];
  const seen = async (viewerId: string) => (await (await ask({ viewerId, family: mehtaFamily, shares })).json()).people.find((p: { personId: string }) => p.personId === "dad").findings.length;
  expect(await seen("asha")).toBe(1);
  expect(await seen("mum")).toBe(0);
});

test.each([
  ["not JSON", "{"],
  ["an unknown viewer", { viewerId: "stranger", family: mehtaFamily }],
  ["an account held by nobody in the family", { viewerId: "mum", family: { ...mehtaFamily, accounts: [{ ...mehtaFamily.accounts[0], holderIds: ["stranger"] }] } }],
  ["money that is not a whole number of paise", { viewerId: "mum", family: { ...mehtaFamily, accounts: [{ ...mehtaFamily.accounts[0], balance: 1.5 }] } }],
])("rejects %s without echoing the data back", async (_, body) => {
  const res = await ask(body);
  expect(res.status).toBe(400);
  expect(await res.text()).not.toMatch(/4821|Asha/);
});
