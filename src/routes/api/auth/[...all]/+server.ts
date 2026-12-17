import type { RequestHandler } from './$types';
import { getAuth } from '#lib/server/auth/auth.ts';
import { readAsRouted } from '#lib/server/http/auth-path.ts';

/**
 * better-auth's own endpoints. docs/01-server-client-contract.md §2 allows this
 * as one of the few legitimate `+server.ts` surfaces.
 *
 * All of them except sign-up. The instance is invitation-only
 * (`docs/10-legal-and-operations.md`): the invitation page is the one place an
 * account is made, and it makes it through the library's server API, which
 * never passes through here. Turning sign-up off in the library would close
 * that door too, so it is closed at the HTTP boundary instead — answered as a
 * route that does not exist, because to a stranger it is one.
 * `tests/integration/closed-sign-up.test.ts`.
 */
const CLOSED = /^\/api\/auth\/sign-up(\/|$)/;

/** A path that will not even decode is refused with it. */
function isClosed(pathname: string): boolean {
	const path = readAsRouted(pathname);
	return path === null || CLOSED.test(path);
}

const handler: RequestHandler = ({ request }) => {
	if (isClosed(new URL(request.url).pathname)) {
		return new Response('Not found', { status: 404 });
	}
	return getAuth().handler(request);
};

export const GET = handler;
export const POST = handler;
