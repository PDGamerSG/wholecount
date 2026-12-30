import { describe, expect, test } from "vitest";
import { checkFamily, viewFor } from "@/engine/check";
import { interestInYear } from "@/engine/interest";
import { sameAccount } from "@/engine/same-account";
import type { Family } from "@/engine/types";
import { LAKH, RUPEE, demat, deposit, family, row, savings, tax, txn } from "./helpers/family";

const of = (f: Family, id: string, answers = {}) => checkFamily(f, answers).people.find((p) => p.personId === id)!;
const doubles = (f: Family, id: string, answers = {}) => of(f, id, answers).findings.filter((x) => x.kind === "double");
const history = Array.from({ length: 8 }, (_, i) => txn(`2026-0${i + 1}-03`, (40_000 + i) * RUPEE, "RENT RECEIVED"));

describe("is it the same account?", () => {
  test("deposit: same number, amount and start date", () => {
    expect(sameAccount(deposit(), deposit({ holderIds: ["mum"], number: "7702" }))).toBe("yes");
  });
  test("deposit: two equal deposits opened together are two deposits", () => {
    expect(sameAccount(deposit(), deposit({ number: "XXXXXX7703" }))).toBe("no");
  });
  test("deposit: equal deposits with hidden numbers cannot be told apart", () => {
    expect(sameAccount(deposit({ number: undefined }), deposit({ number: undefined }))).toBe("unknown");
  });
  test("deposit: the same last four digits with another amount is another deposit", () => {
    expect(sameAccount(deposit(), deposit({ principal: 2 * LAKH }))).toBe("no");
  });
  test("deposit: a missing start date leaves it open", () => {
    expect(sameAccount(deposit(), deposit({ openedOn: undefined }))).toBe("unknown");
  });
  test("savings: same last four digits needs matching entries as proof", () => {
    expect(sameAccount(savings({ txns: history }), savings({ txns: history.map((t) => ({ ...t, id: `${t.id}b` })) }))).toBe("yes");
    expect(sameAccount(savings({ txns: history }), savings({ txns: history.map((t) => ({ ...t, amount: t.amount + 700_00 })) }))).toBe("no");
    expect(sameAccount(savings(), savings())).toBe("unknown");
  });
  test("savings: a long shared number is enough", () => {
    expect(sameAccount(savings({ number: "50100123454821" }), savings({ number: "XX100123454821" }))).toBe("yes");
  });
  test("savings: entries are compared only for days both fetches cover", () => {
    const early = savings({ coverage: { from: "2026-01-01", to: "2026-05-31" }, txns: history.slice(0, 5) });
    const late = savings({ coverage: { from: "2026-03-01", to: "2026-08-31" }, txns: history.slice(2) });
    expect(sameAccount(early, late)).toBe("yes");
  });
  test("another bank or another kind is never the same", () => {
    expect(sameAccount(deposit(), deposit({ institution: "HDFC Bank" }))).toBe("no");
    expect(sameAccount(deposit(), savings({ institution: "State Bank of India", number: "XXXXXX7702" }))).toBe("no");
  });
  test("demat: same digits and same shares", () => {
    expect(sameAccount(demat(), demat({ holderIds: ["mum"] }))).toBe("yes");
    expect(sameAccount(demat(), demat({ holdings: ["NTPC"] }))).toBe("no");
  });
});

describe("one joint deposit imported by both holders", () => {
  const theirs = [deposit({ id: "a" }), deposit({ id: "b", holderIds: ["mum"], number: "XXXXXXX7702" })];
  const f = family(theirs);
  test("the family total has it once, and says so", () => {
    const r = checkFamily(f);
    expect(r.linkedTotal).toBe(5.3 * LAKH);
    expect(r.countedOnce).toBe(5.3 * LAKH);
  });
  test("both holders are told, and nobody is asked anything", () => {
    expect(doubles(f, "dad")).toMatchObject([{ verdict: "explained", amount: 5.3 * LAKH }]);
    expect(doubles(f, "mum")).toHaveLength(1);
    expect(doubles(f, "me")).toEqual([]);
    expect(of(f, "dad").toLookAt).toBe(0);
  });
  test("'they are different' puts the second one back", () => {
    const [{ id }] = doubles(f, "dad");
    const r = checkFamily(f, { [id]: "different" });
    expect(r.linkedTotal).toBe(10.6 * LAKH);
    expect(r.countedOnce).toBe(0);
  });
  test("three copies are still one account", () => {
    expect(checkFamily(family([...theirs, deposit({ id: "c", holderIds: ["dad", "mum"] })])).linkedTotal).toBe(5.3 * LAKH);
  });
});

test("counting a joint deposit twice would hide a forgotten one", () => {
  const joint = deposit({ id: "a", holderIds: ["dad", "mum"] });
  const copy = { ...joint, id: "b", number: "7702" };
  const once = interestInYear(joint, 2025);
  // The bank reported twice the interest of the one deposit they linked: another deposit exists.
  const f = family([joint, copy], { dad: tax(row({ amount: once * 2 })) });
  expect(of(f, "dad").findings.find((x) => x.kind === "account")).toMatchObject({ verdict: "look", amount: once });
});

describe("when it cannot be sure", () => {
  const f = family([savings({ id: "a" }), savings({ id: "b", holderIds: ["mum"], balance: 3 * LAKH })]);
  test("both stay in the total, with the amount in doubt shown", () => {
    expect(checkFamily(f)).toMatchObject({ linkedTotal: 4 * LAKH, countedOnce: 0, maybeTwice: 3 * LAKH });
  });
  test("each person is asked about their own account, without the other's name or balance", () => {
    const [mine] = doubles(f, "dad");
    expect(mine).toMatchObject({ verdict: "cannot_tell", amount: LAKH });
    expect(JSON.stringify(mine)).not.toMatch(/Mum|3,00,000|"b"/);
  });
  test("'it is joint' counts it once, at the lower of two equally new balances", () => {
    const [{ id }] = doubles(f, "dad");
    expect(checkFamily(f, { [id]: "same" }).linkedTotal).toBe(LAKH);
  });
  test("two holders who disagree leave it open", () => {
    const a = doubles(f, "dad")[0].id;
    const b = doubles(f, "mum")[0].id;
    expect(checkFamily(f, { [a]: "same", [b]: "different" })).toMatchObject({ linkedTotal: 4 * LAKH, maybeTwice: 3 * LAKH });
  });
});

test("the same account from the aggregator and from a file keeps the newer balance and the whole history", () => {
  const file = savings({ id: "file", balance: LAKH, coverage: { from: "2025-04-01", to: "2026-05-31" }, txns: history.slice(0, 5) });
  const live = savings({ id: "live", balance: 2 * LAKH, coverage: { from: "2026-03-01", to: "2026-12-20" }, txns: history.slice(2) });
  expect(checkFamily(family([file, live])).linkedTotal).toBe(2 * LAKH);
});

test("a shared finding about a joint account stays private to its holders", () => {
  const f = family([deposit({ id: "a" }), deposit({ id: "b", holderIds: ["mum"] })]);
  expect(viewFor("me", checkFamily(f), []).people.flatMap((p) => p.findings)).toEqual([]);
});

describe("the order records arrive in never matters", () => {
  const orders = <T,>(xs: T[]): T[][] => (xs.length < 2 ? [xs] : xs.flatMap((x, i) => orders([...xs.slice(0, i), ...xs.slice(i + 1)]).map((r) => [x, ...r])));
  const results = (records: ReturnType<typeof deposit>[]) =>
    new Set(orders(records).map((o) => { const r = checkFamily(family(o)); return JSON.stringify([r.linkedTotal, r.countedOnce, r.maybeTwice, r.people.map((p) => p.findings.map((f) => [f.id, f.verdict]).sort())]); }));

  test("one record connects two that could not be matched to each other", () => {
    const at = (from: string, to: string, first: number, last: number) => ({ coverage: { from, to }, txns: history.slice(first, last) });
    const early = savings({ id: "a", ...at("2026-01-01", "2026-03-31", 0, 3) });
    const late = savings({ id: "b", holderIds: ["mum"], ...at("2026-05-01", "2026-08-31", 4, 8) });
    const whole = savings({ id: "c", ...at("2026-01-01", "2026-08-31", 0, 8) });
    expect(results([early, late, whole]).size).toBe(1);
    expect(checkFamily(family([early, late, whole])).linkedTotal).toBe(LAKH);
  });
  test("one record fits two that are certainly different: nothing is joined, and it asks", () => {
    const a = savings({ id: "a", number: "11114821", coverage: undefined, txns: undefined });
    const b = savings({ id: "b", number: "22224821", coverage: undefined, txns: undefined });
    const c = savings({ id: "c", number: "XXXX4821", coverage: undefined, txns: undefined });
    expect(results([a, b, c]).size).toBe(1);
    expect(checkFamily(family([a, b, c]))).toMatchObject({ linkedTotal: 3 * LAKH, countedOnce: 0 });
  });
  test("copies with different missing details", () => {
    const records = [deposit({ id: "a", balance: 5 * LAKH }), deposit({ id: "b", openedOn: undefined, balance: 5 * LAKH, holderIds: ["mum"] }), deposit({ id: "c", balance: 5 * LAKH, holderIds: ["mum"] }), deposit({ id: "d", number: undefined, balance: 5 * LAKH })];
    expect(results(records).size).toBe(1);
  });
});

describe("the message says what was really done", () => {
  const n = (id: string, number: string) => deposit({ id, number, balance: 5 * LAKH });
  test("a record that fits two different accounts is asked about, never called counted once", () => {
    const f = family([n("a", "000011117702"), n("b", "XXXXXX7702"), n("c", "000022227702")]);
    expect(checkFamily(f)).toMatchObject({ linkedTotal: 15 * LAKH, countedOnce: 0, maybeTwice: 10 * LAKH });
    expect(doubles(f, "dad").length).toBeGreaterThan(0);
    for (const x of doubles(f, "dad")) expect(x).toMatchObject({ verdict: "cannot_tell" });
    expect(JSON.stringify(doubles(f, "dad"))).not.toMatch(/counted once/);
  });
  test("after 'they are different' it no longer says counted once, and it is settled", () => {
    const f = family([deposit({ id: "a" }), deposit({ id: "b", holderIds: ["mum"] })]);
    const [{ id }] = doubles(f, "dad");
    const [after] = doubles(f, "dad", { [id]: "different" });
    expect(after.title).not.toMatch(/counted once/);
    expect(of(f, "dad", { [id]: "different" }).toLookAt).toBe(0);
  });
});
