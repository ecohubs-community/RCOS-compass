/**
 * Mentions as people write them, and as the record keeps them.
 *
 * A mention is stored as the member's number — `@M-0142` — because a number
 * stays right through a rename, a shared name and an erasure, and a name does
 * not. Nobody should have to type one, though. A member writes `@Lena Vogt`,
 * the text is saved with her number, and an edit box shows her name again.
 *
 * A name two members share is left as text in both directions. Guessing which
 * Ana was meant would tell the wrong person, and turning a number back into a
 * name the text could not be saved from again would quietly drop the mention.
 */
export type MentionMember = { token: string; label: string };

/** `@M-0142`, as the markdown parser reads it. */
const TOKEN = /(?<![\p{L}\p{N}_@.])@M-\d{4,7}(?![\p{L}\p{N}_])/gu;

const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Labels carried by exactly one member, by their lower-cased form. */
function unique(members: readonly MentionMember[]): Map<string, MentionMember> {
	const seen = new Map<string, MentionMember | null>();
	for (const member of members) {
		const key = member.label.toLocaleLowerCase();
		seen.set(key, seen.has(key) ? null : member);
	}
	return new Map([...seen].filter((entry): entry is [string, MentionMember] => entry[1] !== null));
}

/** A member's first name: the first word of their label. */
const firstWord = (label: string) => label.trim().split(/\s+/u)[0] ?? '';

/**
 * First names carried by exactly one member, and by nobody as a whole label.
 *
 * People write "@Lena", not "@Lena Vogt" — and a mention that silently
 * mentions nobody is worse than none, because the writer believes Lena was
 * told (`openspec/changes/members-come-back` D5). A first name that is also
 * somebody's entire label belongs to that somebody: the full-label pass has
 * already given it to them, and this must not give it to anyone else.
 */
function uniqueFirstNames(members: readonly MentionMember[]): Map<string, MentionMember> {
	const labels = new Set(members.map((member) => member.label.toLocaleLowerCase()));
	const seen = new Map<string, MentionMember | null>();
	for (const member of members) {
		const key = firstWord(member.label).toLocaleLowerCase();
		if (!key || key === member.label.toLocaleLowerCase()) continue;
		seen.set(key, seen.has(key) ? null : member);
	}
	return new Map(
		[...seen].filter(
			(entry): entry is [string, MentionMember] => entry[1] !== null && !labels.has(entry[0])
		)
	);
}

/**
 * `@Name` wherever it stands as a mention: not inside an address or a word.
 *
 * A stored `@M-0042` is matched first and left alone (its group is empty), so
 * no name can be read inside one — a member called "M Chen" would otherwise
 * turn every other mention's `@M` into theirs.
 */
function mentionPattern(names: string[]): RegExp {
	// Longest first, so "@Ana Maria" is not read as "@Ana" followed by "Maria".
	const alternatives = [...names].sort((a, b) => b.length - a.length).map(escape);
	return new RegExp(
		`${TOKEN.source}|(?<![\\p{L}\\p{N}_@.])@(${alternatives.join('|')})(?![\\p{L}\\p{N}_])`,
		'giu'
	);
}

/**
 * `@Lena Vogt` → `@M-0042`, for every name exactly one member carries — and
 * `@Lena` too, when she is the only Lena.
 *
 * One pass over both, so a token made from a full name is never read again
 * for a first name.
 */
export function namesToMentions(text: string, members: readonly MentionMember[]): string {
	if (!text.includes('@')) return text;
	const byName = unique(members);
	const byFirst = uniqueFirstNames(members);
	if (byName.size === 0 && byFirst.size === 0) return text;

	const names = [
		...[...byName.values()].map((member) => member.label),
		...[...byFirst.values()].map((member) => firstWord(member.label))
	];
	return text.replace(
		mentionPattern(names),
		(whole, name: string | undefined, offset: number, all: string) => {
			if (name === undefined) return whole;
			const key = name.toLocaleLowerCase();
			const named = byName.get(key);
			if (named) return named.token;
			const member = byFirst.get(key);
			if (!member) return whole;
			// "@Lena Vogtish": the whole name run into a word, which the full-name
			// alternative refused. Reading its first word as a mention would undo that.
			const rest = member.label.slice(firstWord(member.label).length);
			const after = all.slice(offset + whole.length, offset + whole.length + rest.length);
			return after.toLocaleLowerCase() === rest.toLocaleLowerCase() ? whole : member.token;
		}
	);
}

/**
 * The `@Name`s in a saved text that mentioned nobody because several members
 * answer to them — "@Ana" with two Anas — and how many do.
 *
 * Only those. Any other `@word` is ordinary text ("@home", a handle, an
 * address), and telling the writer about it would be noise; a shared first
 * name is the one case where they meant somebody and reached nobody.
 */
export function unresolvedMentions(
	text: string,
	members: readonly MentionMember[]
): { name: string; count: number }[] {
	if (!text.includes('@')) return [];
	const carriers = new Map<string, number>();
	for (const member of members) {
		const key = firstWord(member.label).toLocaleLowerCase();
		if (key) carriers.set(key, (carriers.get(key) ?? 0) + 1);
	}
	const shared = [...carriers].filter(([, n]) => n > 1).map(([key]) => key);
	if (shared.length === 0) return [];

	const found = new Map<string, { name: string; count: number }>();
	for (const match of text.matchAll(mentionPattern(shared))) {
		if (match[1] === undefined) continue;
		const key = match[1].toLocaleLowerCase();
		// "@Ana" that one member carries as a whole label was resolved before the
		// text was saved, so a match here is one that reached nobody.
		if (!found.has(key)) found.set(key, { name: match[1], count: carriers.get(key) ?? 0 });
	}
	return [...found.values()];
}

/** `@M-0042` → `@Lena Vogt`, where that name would come back as the same mention. */
export function mentionsToNames(text: string, members: readonly MentionMember[]): string {
	const byName = unique(members);
	const byToken = new Map([...byName.values()].map((member) => [member.token, member]));
	return text.replace(TOKEN, (token) => {
		const member = byToken.get(token);
		return member ? `@${member.label}` : token;
	});
}
