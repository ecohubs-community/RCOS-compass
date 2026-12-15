DROP INDEX `clause_coverage_definition_idx`;--> statement-breakpoint
DROP INDEX `clause_coverage_idx`;--> statement-breakpoint
CREATE INDEX `clause_coverage_clause_idx` ON `clause_coverage` (`community_standard_id`,`clause_key`);--> statement-breakpoint
CREATE UNIQUE INDEX `clause_coverage_idx` ON `clause_coverage` (`definition_id`,`clause_key`);--> statement-breakpoint
DROP INDEX `definition_section_idx`;--> statement-breakpoint
CREATE UNIQUE INDEX `definition_section_unnamed_idx` ON `definition` (`community_standard_id`,`section_key`) WHERE "definition"."section_key" is not null and "definition"."title" is null;--> statement-breakpoint
CREATE UNIQUE INDEX `definition_section_title_idx` ON `definition` (`community_standard_id`,`section_key`,`title`) WHERE "definition"."section_key" is not null;--> statement-breakpoint
-- A thread that has produced a decision belongs to the definition it adopted, so
-- its next freeze is that definition's next version
-- (`openspec/changes/definitions-answer-clauses` D5).
UPDATE `discussion` SET `definition_id` = (
	SELECT `definition_version`.`definition_id` FROM `definition_version`
	WHERE `definition_version`.`decision_id` = `discussion`.`frozen_decision_id`
)
WHERE `definition_id` IS NULL AND `frozen_decision_id` IS NOT NULL;
