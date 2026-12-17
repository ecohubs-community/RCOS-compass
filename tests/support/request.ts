// @ts-expect-error -- exported for SvelteKit's own runtime, with no types.
import { with_request_store as untyped } from '@sveltejs/kit/internal/server';

const withRequestStore = untyped as <T>(store: unknown, run: () => T) => T;

/**
 * Call a route's `load` or action the way SvelteKit does: inside the request.
 *
 * `resolve` from `$app/paths` answers differently there. With no request around
 * it, `resolve('/join')` is `/join`; while `/join/<token>` is being answered it
 * is `../join`, relative to that page. A test that calls the function bare sees
 * the first, and so did not notice a relative path going out in a mail.
 */
export function inRequest<E extends { url: URL }, T>(event: E, run: (event: E) => T): T {
	return withRequestStore({ event, state: {} }, () => run(event));
}
