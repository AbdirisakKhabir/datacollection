-- Phase 7 §5.2: the plain phone columns go. Run scripts/encrypt-existing-phones.ts first.
-- Guard: the CHECK fails (and the migration stops, nothing dropped) if any plain
-- number has no encrypted copy yet.
CREATE TEMPORARY TABLE `_phone_guard` (`left_count` INT NOT NULL, CHECK (`left_count` = 0));
INSERT INTO `_phone_guard` (`left_count`) SELECT
  (SELECT COUNT(*) FROM `users` WHERE `phone` IS NOT NULL AND `phone` <> '' AND `phoneEnc` IS NULL) +
  (SELECT COUNT(*) FROM `responses` WHERE `phone` IS NOT NULL AND `phone` <> '' AND `phoneEnc` IS NULL);
DROP TEMPORARY TABLE `_phone_guard`;

-- DropIndex
DROP INDEX `responses_surveyId_phone_idx` ON `responses`;

-- DropIndex
DROP INDEX `users_phone_key` ON `users`;

-- AlterTable
ALTER TABLE `responses` DROP COLUMN `phone`;

-- AlterTable
ALTER TABLE `users` DROP COLUMN `phone`;
