-- AlterTable
ALTER TABLE `survey_version_texts` ADD COLUMN `consent` TEXT NULL;

-- AlterTable
ALTER TABLE `surveys` ADD COLUMN `abandonAfterHours` INTEGER NOT NULL DEFAULT 24,
    ADD COLUMN `askCustomerType` ENUM('OFF', 'OPTIONAL', 'REQUIRED') NOT NULL DEFAULT 'OFF',
    ADD COLUMN `askPhone` ENUM('OFF', 'OPTIONAL', 'REQUIRED') NOT NULL DEFAULT 'OFF',
    ADD COLUMN `askRegion` ENUM('OFF', 'OPTIONAL', 'REQUIRED') NOT NULL DEFAULT 'OFF',
    ADD COLUMN `botCheck` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `completedCount` INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN `showBackButton` BOOLEAN NOT NULL DEFAULT true;

-- CreateTable
CREATE TABLE `share_links` (
    `id` VARCHAR(191) NOT NULL,
    `surveyId` VARCHAR(191) NOT NULL,
    `token` VARCHAR(16) NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `source` ENUM('DEFAULT', 'WHATSAPP', 'FACEBOOK', 'INSTAGRAM', 'TIKTOK', 'WEBSITE', 'APP', 'QR_POSTER', 'EMAIL', 'BRANCH', 'OTHER') NOT NULL DEFAULT 'OTHER',
    `presetRegionId` VARCHAR(191) NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `expiresAt` DATETIME(3) NULL,
    `visits` INTEGER NOT NULL DEFAULT 0,
    `starts` INTEGER NOT NULL DEFAULT 0,
    `completes` INTEGER NOT NULL DEFAULT 0,
    `createdById` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `share_links_token_key`(`token`),
    INDEX `share_links_surveyId_idx`(`surveyId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `share_link_visits` (
    `shareLinkId` VARCHAR(191) NOT NULL,
    `deviceId` VARCHAR(32) NOT NULL,
    `day` DATE NOT NULL,

    PRIMARY KEY (`shareLinkId`, `deviceId`, `day`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `responses` (
    `id` VARCHAR(191) NOT NULL,
    `number` INTEGER NOT NULL AUTO_INCREMENT,
    `surveyId` VARCHAR(191) NOT NULL,
    `versionId` VARCHAR(191) NOT NULL,
    `shareLinkId` VARCHAR(191) NULL,
    `channel` ENUM('WEB', 'SMS', 'USSD', 'FIELD', 'WHATSAPP', 'IVR') NOT NULL DEFAULT 'WEB',
    `language` VARCHAR(10) NOT NULL,
    `status` ENUM('IN_PROGRESS', 'COMPLETED', 'ABANDONED', 'SCREENED_OUT') NOT NULL DEFAULT 'IN_PROGRESS',
    `qualityStatus` ENUM('OK', 'FLAGGED', 'APPROVED', 'REJECTED') NOT NULL DEFAULT 'OK',
    `isTest` BOOLEAN NOT NULL DEFAULT false,
    `regionId` VARCHAR(191) NULL,
    `customerType` VARCHAR(10) NULL,
    `phone` VARCHAR(20) NULL,
    `deviceId` VARCHAR(32) NULL,
    `deviceType` VARCHAR(20) NULL,
    `browser` VARCHAR(60) NULL,
    `ipHash` CHAR(64) NULL,
    `resumeToken` VARCHAR(32) NULL,
    `path` JSON NOT NULL,
    `startedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `lastActivityAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `completedAt` DATETIME(3) NULL,
    `durationSeconds` INTEGER NULL,
    `notes` TEXT NULL,
    `reviewedById` VARCHAR(191) NULL,
    `reviewedAt` DATETIME(3) NULL,
    `rejectReason` VARCHAR(255) NULL,
    `deletedAt` DATETIME(3) NULL,

    UNIQUE INDEX `responses_number_key`(`number`),
    UNIQUE INDEX `responses_resumeToken_key`(`resumeToken`),
    INDEX `responses_surveyId_status_idx`(`surveyId`, `status`),
    INDEX `responses_surveyId_qualityStatus_idx`(`surveyId`, `qualityStatus`),
    INDEX `responses_surveyId_completedAt_idx`(`surveyId`, `completedAt`),
    INDEX `responses_surveyId_phone_idx`(`surveyId`, `phone`),
    INDEX `responses_surveyId_deviceId_idx`(`surveyId`, `deviceId`),
    INDEX `responses_surveyId_ipHash_completedAt_idx`(`surveyId`, `ipHash`, `completedAt`),
    INDEX `responses_regionId_idx`(`regionId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `answers` (
    `id` VARCHAR(191) NOT NULL,
    `responseId` VARCHAR(191) NOT NULL,
    `questionKey` VARCHAR(60) NOT NULL,
    `questionType` ENUM('SINGLE_CHOICE', 'MULTIPLE_CHOICE', 'TEXT', 'NUMBER', 'RATING', 'NPS', 'YES_NO') NOT NULL,
    `status` ENUM('ANSWERED', 'SKIPPED', 'NOT_SHOWN') NOT NULL DEFAULT 'ANSWERED',
    `valueText` TEXT NULL,
    `valueNumber` INTEGER NULL,
    `valueOptions` JSON NULL,
    `answeredAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `answers_questionKey_idx`(`questionKey`),
    UNIQUE INDEX `answers_responseId_questionKey_key`(`responseId`, `questionKey`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `quality_flags` (
    `id` VARCHAR(191) NOT NULL,
    `responseId` VARCHAR(191) NOT NULL,
    `code` VARCHAR(30) NOT NULL,
    `reason` VARCHAR(255) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `quality_flags_code_idx`(`code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `share_links` ADD CONSTRAINT `share_links_surveyId_fkey` FOREIGN KEY (`surveyId`) REFERENCES `surveys`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `share_links` ADD CONSTRAINT `share_links_presetRegionId_fkey` FOREIGN KEY (`presetRegionId`) REFERENCES `regions`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `share_links` ADD CONSTRAINT `share_links_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `responses` ADD CONSTRAINT `responses_surveyId_fkey` FOREIGN KEY (`surveyId`) REFERENCES `surveys`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `responses` ADD CONSTRAINT `responses_versionId_fkey` FOREIGN KEY (`versionId`) REFERENCES `survey_versions`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `responses` ADD CONSTRAINT `responses_shareLinkId_fkey` FOREIGN KEY (`shareLinkId`) REFERENCES `share_links`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `responses` ADD CONSTRAINT `responses_regionId_fkey` FOREIGN KEY (`regionId`) REFERENCES `regions`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `responses` ADD CONSTRAINT `responses_reviewedById_fkey` FOREIGN KEY (`reviewedById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `answers` ADD CONSTRAINT `answers_responseId_fkey` FOREIGN KEY (`responseId`) REFERENCES `responses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `quality_flags` ADD CONSTRAINT `quality_flags_responseId_fkey` FOREIGN KEY (`responseId`) REFERENCES `responses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
