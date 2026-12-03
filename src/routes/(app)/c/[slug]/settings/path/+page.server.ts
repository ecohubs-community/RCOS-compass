import { fail } from '@sveltejs/kit';
import { ctxCan } from '#lib/server/auth/guard.ts';
import { getDb } from '#lib/server/db/index.ts';
import { DEFAULT_WEIGHTS } from '#lib/server/db/schema/path.ts';
import {
	applyPreset,
	DEFAULT_WEIGHTS_PRESETS,
	setStrengths,
	setWeights,
	STRENGTH_LEVELS
} from '#lib/server/services/ordering.ts';
import { orderingSettings } from '#lib/server/services/ordering-settings.ts';
import type { Actions, PageServerLoad } from './$types';

/**
 * How the path is ordered, as a screen. UI spec §4.4.
 *
 * "A visible, editable, versioned settings object, not hidden logic" is the
 * design brief. The numbers are the setting, but they were a poor explanation:
 * a steward read "250 / ships 250" as a score out of 250. So the screen leads
 * with the question a community actually has — what should we tackle first —
 * then named levels for the two inputs that are safe to turn, and keeps the
 * four raw numbers behind Advanced, with a warning when they break the order.
 */
const FIELDS = ['dependency', 'severity', 'risk', 'attention'] as const;
type Field = (typeof FIELDS)[number];

/** A 400 from a service becomes the sentence it carries; anything else is thrown. */
function refused(problem: unknown) {
	const http = problem as { status?: number; body?: { message?: string } };
	if (http.status === 400) return fail(400, { error: http.body?.message ?? '' });
	throw problem;
}

export const load: PageServerLoad = ({ locals }) => {
	const ctx = locals.ctx!;
	return {
		settings: orderingSettings(ctx, { db: getDb() }),
		defaults: DEFAULT_WEIGHTS,
		presets: DEFAULT_WEIGHTS_PRESETS.map((preset) => preset.id),
		levels: STRENGTH_LEVELS,
		can: { manage: ctxCan(ctx, 'settings.manage') }
	};
};

export const actions: Actions = {
	preset: async (event) => {
		const form = await event.request.formData();
		try {
			applyPreset(event.locals.ctx!, String(form.get('preset')), { db: getDb() });
		} catch (problem) {
			return refused(problem);
		}
		return { saved: true };
	},

	strengths: async (event) => {
		const form = await event.request.formData();
		try {
			setStrengths(
				event.locals.ctx!,
				{ risk: String(form.get('risk')), attention: String(form.get('attention')) },
				{ db: getDb() }
			);
		} catch (problem) {
			return refused(problem);
		}
		return { saved: true };
	},

	save: async (event) => {
		const form = await event.request.formData();

		/**
		 * A field left blank is not a zero.
		 *
		 * `Number('')` is 0, so an empty box used to save as "this input is off" —
		 * and boxes went empty on their own, because a successful `use:enhance`
		 * submit resets the form and Svelte only rewrites the inputs whose value
		 * changed. A steward who edited one number and saved twice silently zeroed
		 * the three they had not touched. The reset is gone; this refuses the
		 * shape anyway, because the action is reachable without JavaScript.
		 */
		const values = {} as Record<Field, number>;
		for (const field of FIELDS) {
			const raw = form.get(field);
			if (raw === null || String(raw).trim() === '') {
				return fail(400, { error: 'Every number needs a value. Use 0 to switch an input off.' });
			}
			values[field] = Number(raw);
		}

		try {
			setWeights(event.locals.ctx!, values, { db: getDb() });
		} catch (problem) {
			return refused(problem);
		}
		return { saved: true };
	},

	reset: async (event) => {
		try {
			setWeights(event.locals.ctx!, { ...DEFAULT_WEIGHTS }, { db: getDb() });
		} catch (problem) {
			return refused(problem);
		}
		return { saved: true };
	}
};
