import { expect, test } from "vitest";
import { institutionKey, sameAccountNumber, sameInstitution } from "@/engine/institutions";

test.each([
  ["STATE BANK OF INDIA (MUMS12345A)", "SBI"],
  ["State Bank of India, CPPC", "SBI"],
  ["HDFC BANK LIMITED", "HDFC Bank"],
  ["THE COSMOS CO-OPERATIVE BANK LTD.", "Cosmos Cooperative Bank"],
  ["ITC LIMITED", "ITC Ltd"],
  ["Department of Posts", "India Post"],
])("%s is %s", (a, b) => expect(sameInstitution(a, b)).toBe(true));

test.each([
  ["HDFC BANK LIMITED", "HDFC LIFE INSURANCE CO LTD"],
  ["HDFC BANK LIMITED", "HDFC MUTUAL FUND"],
  ["SBI", "SBI CARDS AND PAYMENT SERVICES LTD"],
  ["ICICI Bank", "ICICI Prudential Life Insurance"],
  ["Bank of India", "State Bank of India"],
  ["Union Bank of India", "Bank of India"],
])("%s is not %s", (a, b) => expect(sameInstitution(a, b)).toBe(false));

test("an empty name never matches anything", () => {
  expect(institutionKey("  ")).toBe("");
  expect(sameInstitution("", "")).toBe(false);
});

test("masked and full numbers match on the digits both show", () => {
  expect(sameAccountNumber("50100123454821", "XXXXXXXXXX4821")).toBe("yes");
  expect(sameAccountNumber("50100123454821", "XXXXXXXXXX4822")).toBe("no");
  expect(sameAccountNumber("50100123454821", undefined)).toBe("unknown");
  expect(sameAccountNumber("XX21", "XXXX4821")).toBe("unknown");
});
