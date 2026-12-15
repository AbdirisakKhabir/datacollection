-- Exports can be confirmed with the authenticator code alone; that confirmation unlocks exports only.

-- AlterTable
ALTER TABLE `user_sessions` ADD COLUMN `exportStepUpAt` DATETIME(3) NULL;
