import { writeFileSync } from "node:fs";
import { statementFile } from "../tests/helpers/statement-file";

/** A made-up statement for the demo, in the tax department's layout. */
const file = statementFile([
  { title: "Interest from savings bank", src: "AIS_SFT_ACNT", from: "AXIS BANK LIMITED (AAACU2414K.AZ101)", rows: [{ "Account Number": "919010041147", "Account Type": "Saving", "Interest amount": 21840 }] },
  { title: "Interest from deposit", src: "AIS_SFT_ACNT", from: "KOTAK MAHINDRA BANK LIMITED (AAACK4409J.AZ202)", rows: [{ "Account Number": "", "Account Type": "Time deposit", "Interest amount": 41300 }] },
  { title: "Interest from savings bank", src: "AIS_SFT_ACNT", from: "STATE BANK OF INDIA (AAACS8577K.AB123)", rows: [{ "Account Number": "20145562031", "Account Type": "Saving", "Interest amount": 412 }] },
  { title: "Dividend", src: "AIS_SFT_PRSN", from: "NTPC LIMITED (AAACN0255D.AZ303)", rows: [{ "Dividend Amount": 3600 }] },
  { title: "Dividend", src: "AIS_SFT_PRSN", from: "POWER GRID LTD (AAACP0252G.AZ304)", rows: [{ "Dividend Amount": 2250 }] },
]);
writeFileSync("public/sample/rohan_2025-26_AIS.json", JSON.stringify(file, null, 1) + "\n");
