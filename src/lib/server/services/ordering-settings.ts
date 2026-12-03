import { requirePermission, type Ctx } from '../auth/guard.js';
import { getDb, type Db } from '../db/index.js';
import { activeStandardView } from './completeness.js';
import {
	activeWeights,
	defaultsPreserveStructure,
	levelFor,
	presetFor,
	weightsHistory,
	type StrengthLevel,
	type Weights,
	type WeightsPresetId
} from './ordering.js';
import { path } from './path.js';

const INPUTS = ['dependency', 'severity', 'risk', 'attention'] as const;
type Input = (typeof INPUTS)[number];

export type OrderingSettings = {
	weights: Weights;
	/** The starting point in use, or null for the community's own mix. */
	preset: WeightsPresetId | null;
	levels: { risk: StrengthLevel | 'custom'; attention: StrengthLevel | 'custom' };
	/**
	 * Whether a question can still never come before one it depends on, and the
	 * smallest dependency weight that keeps it so — from the loaded standard,
	 * never a constant. Null when the community has no active standard.
	 */
	structure: { ok: boolean; minimumDependency: number } | null;
	/** What each input is doing to this community's list right now. */
	influence: Record<Input, { share: number; affects: number }>;
	questions: number;
	preview: { sectionKey: string; question: string; reason: string }[];
	isDefault: boolean;
	changedAt: number | null;
	history: (Weights & { changedAt: number })[];
};

/**
 * Everything the "How the path is ordered" screen shows, in one read.
 *
 * Lives beside `ordering.ts` rather than in it because it needs `path()`, which
 * itself depends on `ordering.ts`.
 */
export function orderingSettings(ctx: Ctx, options: { db?: Db } = {}): OrderingSettings {
	requirePermission(ctx, 'community.read');
	const db = options.db ?? getDb();

	const row = activeWeights(db, ctx.community.id);
	const weights: Weights = {
		dependency: row.dependency,
		severity: row.severity,
		risk: row.risk,
		attention: row.attention
	};

	const history = weightsHistory(ctx, { db });
	const active = history.find((entry) => entry.active) ?? null;

	const standard = activeStandardView(db, ctx);
	const check = standard ? defaultsPreserveStructure(standard.view, weights) : null;

	/**
	 * Measured rather than asserted: `points` is `value × weight`, so the points
	 * an input contributes across every open question is its share of the order —
	 * including the case a weight cannot show, an input set high that nothing in
	 * this community triggers.
	 */
	const items = path(ctx, { db });
	const totals = Object.fromEntries(INPUTS.map((i) => [i, 0])) as Record<Input, number>;
	const affects = Object.fromEntries(INPUTS.map((i) => [i, 0])) as Record<Input, number>;
	for (const item of items) {
		for (const input of INPUTS) {
			const contribution = item.contributions[input];
			totals[input] += Math.abs(contribution.points);
			if (contribution.because !== null && contribution.points !== 0) affects[input] += 1;
		}
	}
	const grandTotal = INPUTS.reduce((sum, input) => sum + totals[input], 0);

	return {
		weights,
		preset: presetFor(weights),
		levels: {
			risk: levelFor('risk', weights.risk),
			attention: levelFor('attention', weights.attention)
		},
		structure: check
			? {
					ok: check.ok,
					// `layerStep > severity` ⇔ `dependency > positions × severity`.
					minimumDependency: check.positions * weights.severity + 1
				}
			: null,
		influence: Object.fromEntries(
			INPUTS.map((input) => [
				input,
				{
					share: grandTotal === 0 ? 0 : Math.round((totals[input] / grandTotal) * 100),
					affects: affects[input]
				}
			])
		) as Record<Input, { share: number; affects: number }>,
		questions: items.length,
		preview: items.slice(0, 8).map((item) => ({
			sectionKey: item.sectionKey,
			question: item.question,
			reason: item.reason
		})),
		isDefault: active === null || active.isDefault,
		changedAt: active?.changedAt.getTime() ?? null,
		history: history
			.filter((entry) => !entry.active)
			.slice(0, 5)
			.map((entry) => ({
				dependency: entry.dependency,
				severity: entry.severity,
				risk: entry.risk,
				attention: entry.attention,
				changedAt: entry.changedAt.getTime()
			}))
	};
}
