import { describe, expect, test } from "vitest";
import { checkFamily } from "@/engine/check";
import { readAggregatorAccount } from "@/ingest/aggregator";
import { family } from "./helpers/family";

const holder = `<Holder name="MADE UP" dob="1950-01-01" mobile="9999999999" nominee="REGISTERED" email="x@example.com" pan="AAAAA0000A" ckycCompliance="true"/>`;
const entry = (o: { id?: string; type?: string; amount: string; at: string; text: string }) =>
  `<Transaction txnId="${o.id ?? ""}" type="${o.type ?? "CREDIT"}" mode="FT" amount="${o.amount}" currentBalance="0" transactionTimestamp="${o.at}" valueDate="${o.at.slice(0, 10)}" narration="${o.text}" reference=""/>`;
const savings = (entries: string, from: string, to: string, balance = "50000.10", ref = "ref-1") => `<?xml version="1.0"?>
<Account xmlns="http://api.rebit.org.in/FISchema/deposit" linkedAccRef="${ref}" maskedAccNumber="XXXXXXXX4821" version="1.2" type="deposit">
<Profile><Holders type="SINGLE">${holder}</Holders></Profile>
<Summary currentBalance="${balance}" balanceDateTime="${to}T09:00:00+05:30" type="SAVINGS" branch="X" facility="OD" ifscCode="X" micrCode="1" openingDate="2010-01-01" currentODLimit="0" drawingLimit="0" status="ACTIVE"/>
<Transactions startDate="${from}" endDate="${to}">${entries}</Transactions></Account>`;
const term = (type = "SINGLE") => `<fi:Account xmlns:fi="http://api.rebit.org.in/FISchema/term_deposit" linkedAccRef="r2" maskedAccNumber="XXXXXXX7719" version="1.1" type="term_deposit">
<fi:Profile><fi:Holders type="${type}">${holder.replace("Holder", "fi:Holder")}</fi:Holders></fi:Profile>
<fi:Summary openingDate="2025-04-01" maturityDate="2027-04-01" principalAmount="225000" interestRate="7.0" currentValue="251000.00" accountType="FIXED"/>
<fi:Transactions startDate="2025-04-01" endDate="2026-12-20"/></fi:Account>`;
const from = { institution: "HDFC Bank", holderIds: ["dad"] };

describe("reading an Account Aggregator record", () => {
  test("a savings account: exact paise, signs and Indian days", () => {
    const { account } = readAggregatorAccount(savings(entry({ amount: "1234.56", at: "2026-05-01T20:00:00Z", text: "RENT RECEIVED" }) + entry({ type: "DEBIT", amount: "0.29", at: "2026-05-02T10:00:00+05:30", text: "M&amp;M CHARGES" }), "2026-05-01", "2026-05-31"), from);
    expect(account).toMatchObject({ kind: "savings", institution: "HDFC Bank", number: "XXXXXXXX4821", balance: 50_000_10, coverage: { from: "2026-05-01", to: "2026-05-31" }, asOf: "2026-05-31T09:00:00+05:30" });
    // 8 pm UTC is already the next day in India.
    expect(account.txns!.map((t) => [t.date, t.amount])).toEqual([["2026-05-02", 1234_56], ["2026-05-02", -29]]);
    expect(account.txns![1].narration).toBe("M&M CHARGES");
  });
  test("a term deposit, with any namespace prefix", () => {
    expect(readAggregatorAccount(term(), { ...from, institution: "State Bank of India" }).account).toMatchObject({ kind: "deposit", principal: 225_000_00, ratePct: 7, openedOn: "2025-04-01", maturesOn: "2027-04-01", balance: 251_000_00 });
  });
  test("a joint record says so, because the record never names the other holder", () => {
    expect(readAggregatorAccount(term("JOINT"), from).joint).toBe(true);
    expect(readAggregatorAccount(term(), from).joint).toBe(false);
  });
  test("the holder's PAN, phone, email and birth date are not kept", () => {
    expect(JSON.stringify(readAggregatorAccount(term(), from))).not.toMatch(/AAAAA0000A|9999999999|example\.com|1950/);
  });
  test("refuses what it does not understand instead of guessing", () => {
    expect(() => readAggregatorAccount("<Account", from)).toThrow();
    expect(() => readAggregatorAccount(savings("", "2026-05-01", "2026-05-31", "12,3x"), from)).toThrow(/amount/i);
    expect(() => readAggregatorAccount(`<!DOCTYPE a [<!ENTITY x "y">]>${term()}`, from)).toThrow();
    expect(() => readAggregatorAccount(term().replace(/term_deposit/g, "gst"), from)).toThrow(/kind/i);
  });
});

describe("refreshing an account", () => {
  const rent = (month: string, id = "") => entry({ id, amount: "18000", at: `2026-${month}-05T10:00:00+05:30`, text: "RENT RECEIVED" });
  const tea = entry({ type: "DEBIT", amount: "20", at: "2026-06-10T09:00:00+05:30", text: "UPI TEA" });
  const first = readAggregatorAccount(savings(rent("04") + rent("05") + rent("06", "9") + tea + tea, "2026-04-01", "2026-06-30", "100000"), from).account;
  const second = readAggregatorAccount(savings(rent("05", "71") + rent("06") + tea + tea + rent("07"), "2026-05-01", "2026-07-31", "118000", "ref-new"), from).account;

  test("overlapping fetches without usable ids become one account with one history", () => {
    const r = checkFamily(family([first, second]));
    expect(r.linkedTotal).toBe(118_000_00);
    expect(r.countedOnce).toBe(100_000_00);
  });
  test("receiving the same fetch again changes nothing", () => {
    const once = checkFamily(family([first, second]));
    const again = checkFamily(family([first, second, { ...second, id: "again" }, { ...first, id: "again2" }]));
    expect(again.linkedTotal).toBe(once.linkedTotal);
  });
});
