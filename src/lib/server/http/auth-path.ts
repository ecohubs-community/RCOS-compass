/**
 * A path as a router might read it: decoded, lower-cased, slashes collapsed and
 * none at the end. Rules about `/api/auth/*` are matched on this, so they hold
 * the day the library starts routing `/Sign-Up` or `//sign-up` the way it routes
 * `/sign-up` today. Null for a path that will not even decode.
 */
export function readAsRouted(pathname: string): string | null {
	try {
		return decodeURIComponent(pathname)
			.toLowerCase()
			.replace(/\/{2,}/g, '/')
			.replace(/(.)\/$/, '$1');
	} catch {
		return null;
	}
}
