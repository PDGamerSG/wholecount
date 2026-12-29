import { expect, test } from "vitest";
import { openStatement, readStatement, startYearFromFileName } from "@/engine/tax-statement";
import { lockStatement, statementFile } from "./helpers/statement-file";

const file = statementFile([
  { title: "Interest from savings bank", src: "AIS_SFT_ACNT", from: "HDFC BANK LIMITED (AAACH2702H.AZ111)", rows: [{ "Account Number": "50100123454821", "Account Type": "Saving", "Interest amount": "4,210.50" }] },
  { title: "Interest from deposit", src: "AIS_SFT_ACNT", from: "STATE BANK OF INDIA (AAACS8577K.AB123)", rows: [{ "Account Number": "", "Account Type": "Time deposit", "Interest amount": 106000 }] },
  { title: "Interest from deposit", src: "AIS_TDS_TCS", from: "STATE BANK OF INDIA (MUMS12345A)", rows: [{ Quarter: "Q1", "Amount Paid/Credited": "26,500" }, { Quarter: "Q2", "Amount Paid/Credited": "26,500" }] },
  { title: "Dividend", src: "AIS_SFT_PRSN", from: "ITC LIMITED (AAACI5950L.AZ222)", rows: [{ "Dividend Amount": "2,150" }] },
  { title: "Purchase of securities and units of mutual funds", src: "AIS_SEC_DEP_MF_HLD_PUR_DIV", from: "CDSL", rows: [{ "Client ID": "1208160012345678", "Market Purchase": "50,000", "Market Sales": "0" }] },
  { title: "Something new next year", src: "AIS_X", from: "WHO KNOWS", rows: [{ Amount: 5 }] },
]);

test("reads names, numbers and amounts from the documented layout", () => {
  const { statement } = readStatement(file, 2025);
  expect(statement.startYear).toBe(2025);
  expect(statement.rows.map((r) => [r.category, r.source, r.reporter, r.accountNumber, r.amount])).toEqual([
    ["savings_interest", "report", "HDFC BANK LIMITED", "50100123454821", 4_210_50],
    ["deposit_interest", "report", "STATE BANK OF INDIA", undefined, 106_000_00],
    ["deposit_interest", "tds", "STATE BANK OF INDIA", undefined, 26_500_00],
    ["deposit_interest", "tds", "STATE BANK OF INDIA", undefined, 26_500_00],
    ["dividend", "report", "ITC LIMITED", undefined, 2_150_00],
    ["securities_trade", "report", "CDSL", "1208160012345678", 50_000_00],
  ]);
});

test("says which sections it did not understand instead of dropping them silently", () => {
  expect(readStatement(file, 2025).notRead).toEqual(["Something new next year"]);
});

test("rejects a file that is not a tax statement", () => {
  expect(() => readStatement({ hello: 1 }, 2025)).toThrow(/not a tax statement/i);
});

test("takes the year from the file name", () => {
  expect(startYearFromFileName("ABCDE1234A_2025-26_AIS_03072026.json")).toBe(2025);
  expect(startYearFromFileName("statement.json")).toBeUndefined();
});

test("opens a locked file with PAN and date of birth, and only with those", async () => {
  const locked = await lockStatement(file, "ABCDE1234A", "21011991");
  const opened = await openStatement(locked, { pan: "abcde1234a", dateOfBirth: "1991-01-21" });
  expect(readStatement(opened, 2025).statement.rows).toHaveLength(6);
  await expect(openStatement(locked, { pan: "ABCDE1234A", dateOfBirth: "1991-01-22" })).rejects.toThrow(/PAN or date of birth/i);
});

test("opens a file that is not locked without asking for anything", async () => {
  expect(await openStatement(JSON.stringify(file))).toEqual(file);
});
