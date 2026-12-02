/**
 * Mail. docs/00-architecture.md §1 and UI spec §4.11.
 *
 * The rule that shapes this interface: **email carries a link and a subject,
 * never content.** Member-visible does not mean inbox-visible, and an inbox is
 * outside every visibility control the app has.
 */
export type Message = {
	to: string;
	subject: string;
	/** A short line plus a link. Not a definition body, not a discussion post. */
	text: string;
	url?: string;
	/**
	 * What this message is, for the record kept when it fails to send.
	 *
	 * Optional because a transport works without it; supplied by the callers that
	 * know, which is all of them. The failure record holds this and never the
	 * recipient — an operator debugging a bounce follows the invitation, not the
	 * address.
	 */
	kind?: string;
	communityId?: string | null;
	/** The invitation or membership this was about. Never an address. */
	ref?: string | null;
};

export interface MailTransport {
	readonly id: string;
	send(message: Message): Promise<void>;
}

/** Captures messages in memory. The only transport any test uses. */
export function memoryTransport(): MailTransport & { sent: Message[] } {
	const sent: Message[] = [];
	return {
		id: 'memory',
		sent,
		send(message) {
			sent.push(message);
			return Promise.resolve();
		}
	};
}

/**
 * The refusal of a server with no `SMTP_URL`. Its own class so a background
 * job can tell it from a mail server that is down: retrying a server that is
 * down may work in a minute, and retrying this cannot work until an operator
 * sets the variable and restarts.
 */
export class MailNotConfiguredError extends Error {
	constructor(subject: string) {
		super(
			`No mail transport configured, so "${subject}" cannot be sent. ` +
				'Set SMTP_URL — invitations and digests depend on it.'
		);
		this.name = 'MailNotConfiguredError';
	}
}

/** Refuses to send, loudly, rather than pretending. Default when SMTP is unset. */
export const unconfiguredTransport: MailTransport = {
	id: 'unconfigured',
	send(message) {
		return Promise.reject(new MailNotConfiguredError(message.subject));
	}
};
