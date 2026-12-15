-- Google Forms–style question types: paragraph, drop-down, file upload, linear scale,
-- multiple-choice grid, tick box grid, date and time.

-- AlterTable
ALTER TABLE `questions` MODIFY `type` ENUM('SINGLE_CHOICE', 'MULTIPLE_CHOICE', 'TEXT', 'NUMBER', 'RATING', 'NPS', 'YES_NO', 'PARAGRAPH', 'DROPDOWN', 'FILE_UPLOAD', 'LINEAR_SCALE', 'CHOICE_GRID', 'CHECKBOX_GRID', 'DATE', 'TIME') NOT NULL;

-- AlterTable
ALTER TABLE `answers` MODIFY `questionType` ENUM('SINGLE_CHOICE', 'MULTIPLE_CHOICE', 'TEXT', 'NUMBER', 'RATING', 'NPS', 'YES_NO', 'PARAGRAPH', 'DROPDOWN', 'FILE_UPLOAD', 'LINEAR_SCALE', 'CHOICE_GRID', 'CHECKBOX_GRID', 'DATE', 'TIME') NOT NULL;

-- AlterTable
ALTER TABLE `answer_options` ADD COLUMN `isRow` BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE `answer_selections` ADD COLUMN `rowKey` VARCHAR(60) NULL;

-- CreateTable
CREATE TABLE `response_files` (
    `id` VARCHAR(191) NOT NULL,
    `responseId` VARCHAR(191) NOT NULL,
    `surveyId` VARCHAR(191) NOT NULL,
    `questionKey` VARCHAR(60) NOT NULL,
    `fileName` VARCHAR(255) NOT NULL,
    `mimeType` VARCHAR(100) NOT NULL,
    `size` INTEGER NOT NULL,
    `sha256` CHAR(64) NOT NULL,
    `storageKey` VARCHAR(255) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `response_files_responseId_questionKey_idx`(`responseId`, `questionKey`),
    INDEX `response_files_surveyId_idx`(`surveyId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `response_files` ADD CONSTRAINT `response_files_responseId_fkey` FOREIGN KEY (`responseId`) REFERENCES `responses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
