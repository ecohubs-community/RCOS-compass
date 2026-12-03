CREATE TABLE `evidence_part` (
	`evidence_id` text NOT NULL,
	`ordinal` integer NOT NULL,
	`passage_id` text,
	`quote` text NOT NULL,
	`excerpt_start` integer,
	`excerpt_end` integer,
	PRIMARY KEY(`evidence_id`, `ordinal`),
	FOREIGN KEY (`evidence_id`) REFERENCES `evidence`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`passage_id`) REFERENCES `passage`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "evidence_part_ordinal_ck" CHECK("evidence_part"."ordinal" >= 2),
	CONSTRAINT "evidence_part_excerpt_ck" CHECK(("evidence_part"."excerpt_start" is null and "evidence_part"."excerpt_end" is null)
				or ("evidence_part"."excerpt_start" is not null and "evidence_part"."excerpt_end" is not null and "evidence_part"."excerpt_start" >= 0 and "evidence_part"."excerpt_start" < "evidence_part"."excerpt_end"))
);
--> statement-breakpoint
CREATE INDEX `evidence_part_passage_idx` ON `evidence_part` (`passage_id`);