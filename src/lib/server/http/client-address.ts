/**
 * Who a request came from, for the limits counted per address and the audit
 * trail. docs/04-security.md §3.
 *
 * adapter-node reads the connection's own address unless `ADDRESS_HEADER` names
 * the header a proxy puts it in. Behind a proxy without it, every visitor has
 * the proxy's address, or none, and shares one allowance — safe, because it
 * limits more and not less, and wrong, because ten mistyped passwords then lock
 * everybody out. README §Deployment says what to set and how to check it.
 */
export const UNKNOWN_ADDRESS = 'unknown';

/**
 * The address, or one name for all the requests that have none. The adapter
 * throws when the header it was told to read is missing; a request must not
 * fail over that.
 */
export function readAddress(read: () => string): string {
	try {
		return read() || UNKNOWN_ADDRESS;
	} catch {
		return UNKNOWN_ADDRESS;
	}
}

/** An address that says nothing about the visitor: none, or this machine's own. */
export function isShared(address: string): boolean {
	return address === UNKNOWN_ADDRESS || address === '::1' || /^(::ffff:)?127\./.test(address);
}
