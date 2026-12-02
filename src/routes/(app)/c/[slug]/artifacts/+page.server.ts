import { getDb } from '#lib/server/db/index.ts';
import { listArtifacts } from '#lib/server/services/artifacts.ts';
import type { PageServerLoad } from './$types';

/**
 * The things the standard asks a community to have.
 *
 * Design: `design_files/platform/RCOS Compass.dc.html`, artboard 12. Read in
 * `services/artifacts.ts`, where the counts are the sidebar's own.
 */
export const load: PageServerLoad = ({ locals }) => {
	const listed = listArtifacts(locals.ctx!, { db: getDb() });
	return listed ?? { artifacts: [], counts: null };
};
