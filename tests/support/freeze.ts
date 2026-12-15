import { eq } from 'drizzle-orm';
import type { Ctx } from '../../src/lib/server/auth/guard.js';
import type { Db } from '../../src/lib/server/db/index.js';
import { clauseCoverage, definition } from '../../src/lib/server/db/schema/definitions.js';
import { discussion } from '../../src/lib/server/db/schema/discussions.js';
import { communityStandard } from '../../src/lib/server/db/schema/tenancy.js';
import {
	freeze,
	freezeOptions,
	type FreezeInput
} from '../../src/lib/server/services/decisions.js';
import { getStandard } from '../../src/lib/server/standard/index.js';

/**
 * A freeze whose steward ticked every required clause of the section and, where
 * it already had a definition, chose to overwrite it.
 *
 * For suites about something else — the register, notifications, search — that
 * need an adopted definition and not the choices on the way to one. Those are
 * tested in `section-definitions.test.ts`, which calls `freeze` itself.
 */
export function freezeWholeSection(ctx: Ctx, input: FreezeInput, options: { db: Db }) {
	const thread = options.db
		.select()
		.from(discussion)
		.where(eq(discussion.id, input.discussionId))
		.get();
	const asked = thread ? freezeOptions(ctx, thread, options) : null;
	const first = asked?.ask ? asked.existing[0] : undefined;
	return freeze(
		ctx,
		{
			answers: asked?.clauses
				.filter((clause) => clause.normativity === 'MUST')
				.map((clause) => clause.key),
			target: first && { kind: 'version', definitionId: first.definitionId },
			...input
		},
		options
	);
}

/**
 * What a freeze of the whole section records, for a definition inserted directly:
 * without it an adopted row answers nothing, and its section stays open.
 */
export function coverWholeSection(db: Db, definitionId: string) {
	const row = db.select().from(definition).where(eq(definition.id, definitionId)).get()!;
	if (!row.communityStandardId) return;
	const standard = db
		.select()
		.from(communityStandard)
		.where(eq(communityStandard.id, row.communityStandardId))
		.get()!;
	for (const clause of getStandard(standard.standardId, standard.version).countableClauses()) {
		if (clause.owner !== row.sectionKey) continue;
		db.insert(clauseCoverage)
			.values({
				communityId: row.communityId,
				communityStandardId: standard.id,
				clauseKey: clause.key,
				definitionId
			})
			.onConflictDoNothing()
			.run();
	}
}
