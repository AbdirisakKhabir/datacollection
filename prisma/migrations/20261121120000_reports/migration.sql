-- AlterTable
ALTER TABLE `answers` ADD COLUMN `surveyId` VARCHAR(191) NULL;

-- CreateTable
CREATE TABLE `answer_selections` (
    `id` VARCHAR(191) NOT NULL,
    `answerId` VARCHAR(191) NOT NULL,
    `responseId` VARCHAR(191) NOT NULL,
    `surveyId` VARCHAR(191) NOT NULL,
    `questionKey` VARCHAR(60) NOT NULL,
    `optionKey` VARCHAR(60) NOT NULL,

    INDEX `answer_selections_surveyId_questionKey_optionKey_idx`(`surveyId`, `questionKey`, `optionKey`),
    INDEX `answer_selections_responseId_idx`(`responseId`),
    INDEX `answer_selections_answerId_idx`(`answerId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `saved_reports` (
    `id` VARCHAR(191) NOT NULL,
    `title` VARCHAR(150) NOT NULL,
    `subtitle` VARCHAR(200) NULL,
    `surveyId` VARCHAR(191) NOT NULL,
    `language` VARCHAR(10) NOT NULL,
    `filters` JSON NOT NULL,
    `sections` JSON NOT NULL,
    `isShared` BOOLEAN NOT NULL DEFAULT false,
    `ownerId` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `saved_reports_surveyId_idx`(`surveyId`),
    INDEX `saved_reports_ownerId_idx`(`ownerId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `report_schedules` (
    `id` VARCHAR(191) NOT NULL,
    `reportId` VARCHAR(191) NOT NULL,
    `frequency` ENUM('DAILY', 'WEEKLY', 'MONTHLY') NOT NULL,
    `dayOfWeek` INTEGER NULL,
    `dayOfMonth` INTEGER NULL,
    `timeOfDay` VARCHAR(5) NOT NULL,
    `formats` JSON NOT NULL,
    `recipientUserIds` JSON NOT NULL,
    `externalEmails` JSON NULL,
    `stopWhenClosed` BOOLEAN NOT NULL DEFAULT true,
    `endsAt` DATETIME(3) NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `nextRunAt` DATETIME(3) NOT NULL,
    `lockedAt` DATETIME(3) NULL,
    `ownerId` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `report_schedules_isActive_nextRunAt_idx`(`isActive`, `nextRunAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `report_runs` (
    `id` VARCHAR(191) NOT NULL,
    `reportId` VARCHAR(191) NOT NULL,
    `scheduleId` VARCHAR(191) NULL,
    `format` ENUM('PDF', 'XLSX') NOT NULL,
    `status` ENUM('PENDING', 'RUNNING', 'SUCCESS', 'FAILED') NOT NULL DEFAULT 'PENDING',
    `attempts` INTEGER NOT NULL DEFAULT 0,
    `filePath` VARCHAR(255) NULL,
    `fileSize` INTEGER NULL,
    `error` VARCHAR(500) NULL,
    `emailedTo` JSON NULL,
    `requestedById` VARCHAR(191) NULL,
    `nextAttemptAt` DATETIME(3) NULL,
    `startedAt` DATETIME(3) NULL,
    `finishedAt` DATETIME(3) NULL,
    `expiresAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `report_runs_reportId_createdAt_idx`(`reportId`, `createdAt`),
    INDEX `report_runs_status_idx`(`status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `answers_surveyId_questionKey_idx` ON `answers`(`surveyId`, `questionKey`);

-- CreateIndex
CREATE INDEX `responses_surveyId_status_qualityStatus_isTest_completedAt_idx` ON `responses`(`surveyId`, `status`, `qualityStatus`, `isTest`, `completedAt`);

-- CreateIndex
CREATE INDEX `responses_surveyId_regionId_idx` ON `responses`(`surveyId`, `regionId`);

-- AddForeignKey
ALTER TABLE `answer_selections` ADD CONSTRAINT `answer_selections_answerId_fkey` FOREIGN KEY (`answerId`) REFERENCES `answers`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `saved_reports` ADD CONSTRAINT `saved_reports_surveyId_fkey` FOREIGN KEY (`surveyId`) REFERENCES `surveys`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `saved_reports` ADD CONSTRAINT `saved_reports_ownerId_fkey` FOREIGN KEY (`ownerId`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `report_schedules` ADD CONSTRAINT `report_schedules_reportId_fkey` FOREIGN KEY (`reportId`) REFERENCES `saved_reports`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `report_schedules` ADD CONSTRAINT `report_schedules_ownerId_fkey` FOREIGN KEY (`ownerId`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `report_runs` ADD CONSTRAINT `report_runs_reportId_fkey` FOREIGN KEY (`reportId`) REFERENCES `saved_reports`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `report_runs` ADD CONSTRAINT `report_runs_scheduleId_fkey` FOREIGN KEY (`scheduleId`) REFERENCES `report_schedules`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `report_runs` ADD CONSTRAINT `report_runs_requestedById_fkey` FOREIGN KEY (`requestedById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

