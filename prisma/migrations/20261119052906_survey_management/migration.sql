-- CreateTable
CREATE TABLE `surveys` (
    `id` VARCHAR(191) NOT NULL,
    `code` VARCHAR(20) NOT NULL,
    `title` VARCHAR(150) NOT NULL,
    `description` TEXT NULL,
    `category` VARCHAR(60) NULL,
    `status` ENUM('DRAFT', 'SCHEDULED', 'LIVE', 'PAUSED', 'CLOSED', 'ARCHIVED') NOT NULL DEFAULT 'DRAFT',
    `statusBeforeArchive` ENUM('DRAFT', 'SCHEDULED', 'LIVE', 'PAUSED', 'CLOSED', 'ARCHIVED') NULL,
    `defaultLanguage` VARCHAR(10) NOT NULL,
    `regionTarget` ENUM('ALL', 'SELECTED') NOT NULL DEFAULT 'ALL',
    `startAt` DATETIME(3) NULL,
    `endAt` DATETIME(3) NULL,
    `responseLimit` INTEGER NULL,
    `minCompletionSeconds` INTEGER NULL,
    `allowMultipleAnswers` BOOLEAN NOT NULL DEFAULT false,
    `currentVersionId` VARCHAR(191) NULL,
    `wasEverPublished` BOOLEAN NOT NULL DEFAULT false,
    `createdById` VARCHAR(191) NOT NULL,
    `updatedById` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `surveys_code_key`(`code`),
    UNIQUE INDEX `surveys_currentVersionId_key`(`currentVersionId`),
    INDEX `surveys_status_idx`(`status`),
    INDEX `surveys_createdById_idx`(`createdById`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `survey_versions` (
    `id` VARCHAR(191) NOT NULL,
    `surveyId` VARCHAR(191) NOT NULL,
    `versionNo` INTEGER NOT NULL,
    `status` ENUM('DRAFT', 'PUBLISHED', 'SUPERSEDED') NOT NULL DEFAULT 'DRAFT',
    `revision` INTEGER NOT NULL DEFAULT 0,
    `changeNote` VARCHAR(255) NULL,
    `publishedAt` DATETIME(3) NULL,
    `publishedById` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `survey_versions_surveyId_versionNo_key`(`surveyId`, `versionNo`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `survey_version_texts` (
    `id` VARCHAR(191) NOT NULL,
    `versionId` VARCHAR(191) NOT NULL,
    `language` VARCHAR(10) NOT NULL,
    `intro` TEXT NULL,
    `thankYou` TEXT NULL,
    `retry` VARCHAR(160) NULL,

    UNIQUE INDEX `survey_version_texts_versionId_language_key`(`versionId`, `language`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `survey_languages` (
    `surveyId` VARCHAR(191) NOT NULL,
    `language` VARCHAR(10) NOT NULL,

    PRIMARY KEY (`surveyId`, `language`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `survey_channels` (
    `surveyId` VARCHAR(191) NOT NULL,
    `channel` ENUM('WEB', 'SMS', 'USSD', 'FIELD', 'WHATSAPP', 'IVR') NOT NULL,

    PRIMARY KEY (`surveyId`, `channel`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `survey_regions` (
    `surveyId` VARCHAR(191) NOT NULL,
    `regionId` VARCHAR(191) NOT NULL,

    PRIMARY KEY (`surveyId`, `regionId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `survey_quotas` (
    `id` VARCHAR(191) NOT NULL,
    `surveyId` VARCHAR(191) NOT NULL,
    `regionId` VARCHAR(191) NOT NULL,
    `target` INTEGER NOT NULL,
    `achieved` INTEGER NOT NULL DEFAULT 0,

    UNIQUE INDEX `survey_quotas_surveyId_regionId_key`(`surveyId`, `regionId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `questions` (
    `id` VARCHAR(191) NOT NULL,
    `versionId` VARCHAR(191) NOT NULL,
    `key` VARCHAR(60) NOT NULL,
    `orderNo` INTEGER NOT NULL,
    `type` ENUM('SINGLE_CHOICE', 'MULTIPLE_CHOICE', 'TEXT', 'NUMBER', 'RATING', 'NPS', 'YES_NO') NOT NULL,
    `isRequired` BOOLEAN NOT NULL DEFAULT true,
    `minValue` INTEGER NULL,
    `maxValue` INTEGER NULL,
    `maxLength` INTEGER NULL,
    `minSelections` INTEGER NULL,
    `maxSelections` INTEGER NULL,
    `allowOther` BOOLEAN NOT NULL DEFAULT false,
    `icon` VARCHAR(255) NULL,
    `displayConditions` JSON NULL,

    INDEX `questions_versionId_orderNo_idx`(`versionId`, `orderNo`),
    UNIQUE INDEX `questions_versionId_key_key`(`versionId`, `key`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `question_translations` (
    `id` VARCHAR(191) NOT NULL,
    `questionId` VARCHAR(191) NOT NULL,
    `language` VARCHAR(10) NOT NULL,
    `text` VARCHAR(500) NOT NULL,
    `helpText` VARCHAR(500) NULL,
    `lowLabel` VARCHAR(60) NULL,
    `highLabel` VARCHAR(60) NULL,
    `audioUrl` VARCHAR(255) NULL,

    UNIQUE INDEX `question_translations_questionId_language_key`(`questionId`, `language`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `answer_options` (
    `id` VARCHAR(191) NOT NULL,
    `questionId` VARCHAR(191) NOT NULL,
    `key` VARCHAR(60) NOT NULL,
    `orderNo` INTEGER NOT NULL,
    `value` VARCHAR(60) NOT NULL,
    `icon` VARCHAR(255) NULL,
    `isOther` BOOLEAN NOT NULL DEFAULT false,

    INDEX `answer_options_questionId_orderNo_idx`(`questionId`, `orderNo`),
    UNIQUE INDEX `answer_options_questionId_key_key`(`questionId`, `key`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `option_translations` (
    `id` VARCHAR(191) NOT NULL,
    `optionId` VARCHAR(191) NOT NULL,
    `language` VARCHAR(10) NOT NULL,
    `label` VARCHAR(200) NOT NULL,
    `audioUrl` VARCHAR(255) NULL,

    UNIQUE INDEX `option_translations_optionId_language_key`(`optionId`, `language`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `logic_rules` (
    `id` VARCHAR(191) NOT NULL,
    `questionId` VARCHAR(191) NOT NULL,
    `orderNo` INTEGER NOT NULL,
    `match` VARCHAR(3) NOT NULL,
    `conditions` JSON NOT NULL,
    `action` VARCHAR(10) NOT NULL,
    `targetKey` VARCHAR(60) NULL,

    INDEX `logic_rules_questionId_orderNo_idx`(`questionId`, `orderNo`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `surveys` ADD CONSTRAINT `surveys_currentVersionId_fkey` FOREIGN KEY (`currentVersionId`) REFERENCES `survey_versions`(`id`) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE `surveys` ADD CONSTRAINT `surveys_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `surveys` ADD CONSTRAINT `surveys_updatedById_fkey` FOREIGN KEY (`updatedById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `survey_versions` ADD CONSTRAINT `survey_versions_surveyId_fkey` FOREIGN KEY (`surveyId`) REFERENCES `surveys`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `survey_versions` ADD CONSTRAINT `survey_versions_publishedById_fkey` FOREIGN KEY (`publishedById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `survey_version_texts` ADD CONSTRAINT `survey_version_texts_versionId_fkey` FOREIGN KEY (`versionId`) REFERENCES `survey_versions`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `survey_languages` ADD CONSTRAINT `survey_languages_surveyId_fkey` FOREIGN KEY (`surveyId`) REFERENCES `surveys`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `survey_channels` ADD CONSTRAINT `survey_channels_surveyId_fkey` FOREIGN KEY (`surveyId`) REFERENCES `surveys`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `survey_regions` ADD CONSTRAINT `survey_regions_surveyId_fkey` FOREIGN KEY (`surveyId`) REFERENCES `surveys`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `survey_regions` ADD CONSTRAINT `survey_regions_regionId_fkey` FOREIGN KEY (`regionId`) REFERENCES `regions`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `survey_quotas` ADD CONSTRAINT `survey_quotas_surveyId_fkey` FOREIGN KEY (`surveyId`) REFERENCES `surveys`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `survey_quotas` ADD CONSTRAINT `survey_quotas_regionId_fkey` FOREIGN KEY (`regionId`) REFERENCES `regions`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `questions` ADD CONSTRAINT `questions_versionId_fkey` FOREIGN KEY (`versionId`) REFERENCES `survey_versions`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `question_translations` ADD CONSTRAINT `question_translations_questionId_fkey` FOREIGN KEY (`questionId`) REFERENCES `questions`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `answer_options` ADD CONSTRAINT `answer_options_questionId_fkey` FOREIGN KEY (`questionId`) REFERENCES `questions`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `option_translations` ADD CONSTRAINT `option_translations_optionId_fkey` FOREIGN KEY (`optionId`) REFERENCES `answer_options`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `logic_rules` ADD CONSTRAINT `logic_rules_questionId_fkey` FOREIGN KEY (`questionId`) REFERENCES `questions`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
