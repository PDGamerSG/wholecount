import neo4j, { type Driver } from "neo4j-driver";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { checkFamily } from "@/engine/check";
import { mehtaFamily } from "@/data/mehta-family";
import { prepareGraph, repeatedLenders, saveFamily, visibleFindings } from "@/graph/family-graph";

const { NEO4J_URI, NEO4J_USER = "neo4j", NEO4J_PASSWORD = "" } = process.env;

/** Needs a throwaway Neo4j. It only touches families whose id starts with "test-". */
describe.skipIf(!NEO4J_URI)("family graph in a real Neo4j", () => {
  let driver: Driver;
  const clean = () => driver.executeQuery("MATCH (f:Family) WHERE f.familyId STARTS WITH 'test-' OPTIONAL MATCH (f)-[:HAS_MEMBER]->(p) OPTIONAL MATCH (p)-[:HAS_FINDING]->(x) OPTIONAL MATCH (p)-[:HOLDS]->(a) DETACH DELETE f, p, x, a");
  const answers = { "asha:loan:swift": "not_mine" as const };
  beforeAll(async () => {
    driver = neo4j.driver(NEO4J_URI!, neo4j.auth.basic(NEO4J_USER, NEO4J_PASSWORD));
    await prepareGraph(driver);
    await clean();
    await saveFamily(driver, "test-1", mehtaFamily, checkFamily(mehtaFamily, answers), [{ findingId: "dad:account:2025:deposit:sbi", withId: "asha" }]);
  });
  afterAll(async () => {
    await clean();
    await driver.close();
  });

  test("a person reaches their own findings and those shared with them", async () => {
    const ids = (await visibleFindings(driver, "test-1", "asha")).map((f) => f.findingId);
    expect(ids).toContain("asha:loan:swift");
    expect(ids).toContain("dad:account:2025:deposit:sbi");
    expect(ids.some((i) => i.startsWith("mum:"))).toBe(false);
    expect(ids.filter((i) => i.startsWith("dad:"))).toHaveLength(1);
  });

  test("saving again replaces, it does not add copies", async () => {
    const before = (await visibleFindings(driver, "test-1", "dad")).length;
    await saveFamily(driver, "test-1", mehtaFamily, checkFamily(mehtaFamily, answers), []);
    expect((await visibleFindings(driver, "test-1", "dad")).length).toBe(before);
    expect((await visibleFindings(driver, "test-1", "asha")).some((f) => f.findingId.startsWith("dad:"))).toBe(false);
  });

  test("one lender denied by several families stands out, without naming any family", async () => {
    expect(await repeatedLenders(driver, 2)).toEqual([]);
    await saveFamily(driver, "test-2", mehtaFamily, checkFamily(mehtaFamily, answers), []);
    expect(await repeatedLenders(driver, 2)).toEqual([{ lender: "Swiftcash Finance", families: 2 }]);
  });
});
