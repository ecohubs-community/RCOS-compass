import { asc, inArray } from 'drizzle-orm';
import type { Db } from '../db/index.js';
import { evidencePart, type Evidence, type EvidencePart } from '../db/schema/documents.js';
import { claimWords } from '../../shared/claim-words.js';

/**
 * The parts of claims that rest on several passages (`multi-passage-evidence`).
 *
 * Part 1 lives on the `evidence` row itself; this reads the rest. Kept apart
 * from `evidence.ts` so the readers that only need a claim's words —
 * provenance, the workspace — do not pull in the whole write path.
 *
 * Callers have already scoped the evidence ids to the caller's community: a
 * part has no community of its own, only the claim it belongs to.
 */
export function partsOf(db: Db, evidenceIds: readonly string[]): Map<string, EvidencePart[]> {
	const byClaim = new Map<string, EvidencePart[]>();
	if (evidenceIds.length === 0) return byClaim;
	const rows = db
		.select()
		.from(evidencePart)
		.where(inArray(evidencePart.evidenceId, [...evidenceIds]))
		.orderBy(asc(evidencePart.evidenceId), asc(evidencePart.ordinal))
		.all();
	for (const row of rows) {
		byClaim.set(row.evidenceId, [...(byClaim.get(row.evidenceId) ?? []), row]);
	}
	return byClaim;
}

/** Everything a claim quoted, every part in order, joined back into text. */
export function claimQuote(
	claim: Pick<Evidence, 'quote'>,
	parts: readonly Pick<EvidencePart, 'quote'>[] = []
): string {
	return claimWords([claim.quote, ...parts.map((part) => part.quote)]);
}
