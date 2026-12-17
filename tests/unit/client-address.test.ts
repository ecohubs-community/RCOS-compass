import { describe, expect, it } from 'vitest';
import {
	UNKNOWN_ADDRESS,
	isShared,
	readAddress
} from '../../src/lib/server/http/client-address.js';

/** What the limiter counts by. adapter-node throws when the header is missing. */
describe('the client address', () => {
	it('is what the adapter read', () => {
		expect(readAddress(() => '203.0.113.4')).toBe('203.0.113.4');
	});

	it('is one shared name when there is none, never a crash', () => {
		expect(readAddress(() => undefined as unknown as string)).toBe(UNKNOWN_ADDRESS);
		expect(readAddress(() => '')).toBe(UNKNOWN_ADDRESS);
		expect(
			readAddress(() => {
				throw new Error('Address header was specified with ADDRESS_HEADER=x-real-ip but is absent');
			})
		).toBe(UNKNOWN_ADDRESS);
	});

	it('is known to be everybody’s when it is the proxy’s own', () => {
		for (const address of [UNKNOWN_ADDRESS, '127.0.0.1', '::1', '::ffff:127.0.0.1']) {
			expect(isShared(address), address).toBe(true);
		}
		for (const address of ['203.0.113.4', '2001:db8::1', '10.0.0.8']) {
			expect(isShared(address), address).toBe(false);
		}
	});
});
