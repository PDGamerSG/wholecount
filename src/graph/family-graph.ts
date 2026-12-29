import neo4j, { type Driver } from "neo4j-driver";
import type { FamilyResult, Share } from "@/engine/check";
import { displayName, institutionKey } from "@/engine/institutions";
import type { Family } from "@/engine/types";

/**
 * (:Family)-[:HAS_MEMBER]->(:Person)-[:HOLDS]->(:Account)-[:HELD_AT]->(:Institution)
 * (:Person)-[:GUARDS]->(:Person)
 * (:Person)-[:HAS_FINDING]->(:Finding)-[:ABOUT]->(:Institution)
 * (:Finding)-[:SHARED_WITH]->(:Person)
 *
 * The graph answers two questions the engine cannot answer alone: who may see a finding,
 * and whether many families deny loans from the same lender. It holds no amounts and no account numbers.
 */
const DB = "neo4j";
const UNIQUE: [string, string][] = [["Family", "familyId"], ["Person", "personKey"], ["Account", "accountKey"], ["Institution", "institutionKey"], ["Finding", "findingKey"]];

export async function prepareGraph(driver: Driver): Promise<void> {
  for (const [label, key] of UNIQUE)
    await driver.executeQuery(`CREATE CONSTRAINT ${label.toLowerCase()}_unique IF NOT EXISTS FOR (n:${label}) REQUIRE n.${key} IS UNIQUE`, {}, { database: DB });
}

/** Replaces everything known about one family in a single transaction. */
export async function saveFamily(driver: Driver, familyId: string, family: Family, result: FamilyResult, shares: Share[]): Promise<void> {
  const key = (id: string) => `${familyId}/${id}`;
  const people = family.people.map((p) => ({ key: key(p.id), personId: p.id, guardian: p.guardianId ? key(p.guardianId) : null }));
  const accounts = family.accounts.map((a) => ({ key: key(a.id), kind: a.kind, institution: institutionKey(a.institution), shown: displayName(a.institution), holders: a.holderIds.map(key) }));
  const findings = result.people.flatMap((p) =>
    p.findings.map((f) => ({ key: key(f.id), findingId: f.id, owner: key(p.personId), kind: f.kind, verdict: f.verdict, answer: f.answer ?? null, institution: institutionKey(f.institution), shown: f.institution })),
  );
  const session = driver.session({ database: DB });
  try {
    await session.executeWrite(async (tx) => {
      await tx.run(
        `MATCH (:Family {familyId: $familyId})-[:HAS_MEMBER]->(p:Person)
         OPTIONAL MATCH (p)-[:HAS_FINDING]->(f:Finding)
         OPTIONAL MATCH (p)-[:HOLDS]->(a:Account)
         DETACH DELETE f, a, p`,
        { familyId },
      );
      await tx.run(
        `MERGE (fam:Family {familyId: $familyId})
         WITH fam UNWIND $people AS row
         MERGE (p:Person {personKey: row.key}) SET p.personId = row.personId
         MERGE (fam)-[:HAS_MEMBER]->(p)`,
        { familyId, people },
      );
      await tx.run(`UNWIND $people AS row WITH row WHERE row.guardian IS NOT NULL MATCH (g:Person {personKey: row.guardian}), (c:Person {personKey: row.key}) MERGE (g)-[:GUARDS]->(c)`, { people });
      await tx.run(
        `UNWIND $accounts AS row
         MERGE (i:Institution {institutionKey: row.institution}) ON CREATE SET i.name = row.shown
         MERGE (a:Account {accountKey: row.key}) SET a.kind = row.kind
         MERGE (a)-[:HELD_AT]->(i)
         WITH a, row UNWIND row.holders AS holder
         MATCH (p:Person {personKey: holder}) MERGE (p)-[:HOLDS]->(a)`,
        { accounts },
      );
      await tx.run(
        `UNWIND $findings AS row
         MATCH (p:Person {personKey: row.owner})
         MERGE (i:Institution {institutionKey: row.institution}) ON CREATE SET i.name = row.shown
         MERGE (f:Finding {findingKey: row.key})
           SET f.findingId = row.findingId, f.kind = row.kind, f.verdict = row.verdict, f.answer = row.answer
         MERGE (p)-[:HAS_FINDING]->(f)
         MERGE (f)-[:ABOUT]->(i)`,
        { findings },
      );
      await tx.run(
        `UNWIND $shares AS row MATCH (f:Finding {findingKey: row.finding}), (p:Person {personKey: row.with}) MERGE (f)-[:SHARED_WITH]->(p)`,
        { shares: shares.map((s) => ({ finding: key(s.findingId), with: key(s.withId) })) },
      );
    });
  } finally {
    await session.close();
  }
}

export interface VisibleFinding { findingId: string; kind: string; verdict: string; shared: boolean }

/** A finding is reachable only from its owner or from someone it was shared with. */
export async function visibleFindings(driver: Driver, familyId: string, personId: string): Promise<VisibleFinding[]> {
  const { records } = await driver.executeQuery(
    `MATCH (me:Person {personKey: $personKey})-[r:HAS_FINDING|SHARED_WITH]-(f:Finding)
     RETURN f.findingId AS findingId, f.kind AS kind, f.verdict AS verdict, type(r) = 'SHARED_WITH' AS shared
     ORDER BY findingId`,
    { personKey: `${familyId}/${personId}` },
    { database: DB, routing: neo4j.routing.READ },
  );
  return records.map((r) => r.toObject() as VisibleFinding);
}

/** For the company's safety team: lenders whose loans several families say are not theirs. */
export async function repeatedLenders(driver: Driver, atLeast: number): Promise<{ lender: string; families: number }[]> {
  const { records } = await driver.executeQuery(
    `MATCH (fam:Family)-[:HAS_MEMBER]->(:Person)-[:HAS_FINDING]->(f:Finding {kind: 'loan', answer: 'not_mine'})-[:ABOUT]->(i:Institution)
     WITH i, count(DISTINCT fam) AS families WHERE families >= $atLeast
     RETURN i.name AS lender, families ORDER BY families DESC, lender`,
    { atLeast: neo4j.int(atLeast) },
    { database: DB, routing: neo4j.routing.READ },
  );
  return records.map((r) => ({ lender: r.get("lender") as string, families: (r.get("families") as { toNumber(): number }).toNumber() }));
}
