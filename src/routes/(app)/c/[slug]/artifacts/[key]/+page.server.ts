import { fail } from '@sveltejs/kit';
import { ctxCan } from '#lib/server/auth/guard.ts';
import { getDb } from '#lib/server/db/index.ts';
import { artifactDetail } from '#lib/server/services/artifacts.ts';
import { parseMarkdown } from '#lib/server/markdown.ts';
import { mentionDirectory } from '#lib/server/services/discussions.ts';
import { publishArtifact, withdrawArtifact } from '#lib/server/services/publishing.ts';
import type { Actions, PageServerLoad } from './$types';

/**
 * One artifact. UI spec §4.8 — "one page per mandatory artifact showing
 * completeness and the clauses that feed it" — and design artboard 15.
 *
 * Everything is read in `services/artifacts.ts`; the counts are the ones the
 * Artifacts list and readiness use, so the three cannot disagree.
 */
export const load: PageServerLoad = ({ locals, params }) => {
	const ctx = locals.ctx!;
	const artifact = artifactDetail(ctx, params.key, { db: getDb() });
	return {
		artifact,
		/** The adopted words, parsed here so the page never renders markup it was handed. */
		text: artifact.text.map((section) => ({
			...section,
			answers: section.answers.map((answer) => ({ ...answer, body: parseMarkdown(answer.body) }))
		})),
		/** Names for `@M-0042` in those words — as the thread they came from shows them. */
		mentionLabels: mentionDirectory(
			ctx,
			artifact.text.flatMap((section) => section.answers.map((answer) => answer.body)),
			{ db: getDb() }
		).labels,
		can: { publish: ctxCan(ctx, 'artifact.publish'), discuss: ctxCan(ctx, 'discussion.create') }
	};
};

export const actions: Actions = {
	/** Publish or withdraw, as one act with one decision — the settings page's own path. */
	publish: async ({ locals, params, request }) => {
		const form = await request.formData();
		try {
			if (form.get('withdraw') === '1') withdrawArtifact(locals.ctx!, params.key, { db: getDb() });
			else publishArtifact(locals.ctx!, params.key, { db: getDb() });
		} catch (problem) {
			const http = problem as { status?: number; body?: { message?: string } };
			if (http.status === 409) return fail(409, { error: http.body?.message ?? '' });
			throw problem;
		}
		return { published: form.get('withdraw') !== '1' };
	}
};
