-- Written by hand (S7-5, ADR 0009): the phone computes the weekly targets, so it queues them too.
CREATE TRIGGER `weekly_targets_pending_insert` AFTER INSERT ON `weekly_targets`
WHEN NOT EXISTS (SELECT 1 FROM local_meta WHERE key = 'applying_pull')
BEGIN
  INSERT INTO `pending_changes` (`table_name`, `row_id`, `version`, `attempts`, `queued_at`)
  VALUES ('weekly_targets', NEW.id, 1, 0, CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER))
  ON CONFLICT (`table_name`, `row_id`) DO UPDATE SET `version` = `version` + 1, `queued_at` = excluded.`queued_at`;
END;
--> statement-breakpoint
CREATE TRIGGER `weekly_targets_pending_update` AFTER UPDATE ON `weekly_targets`
WHEN NOT EXISTS (SELECT 1 FROM local_meta WHERE key = 'applying_pull')
BEGIN
  INSERT INTO `pending_changes` (`table_name`, `row_id`, `version`, `attempts`, `queued_at`)
  VALUES ('weekly_targets', NEW.id, 1, 0, CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER))
  ON CONFLICT (`table_name`, `row_id`) DO UPDATE SET `version` = `version` + 1, `queued_at` = excluded.`queued_at`;
END;
