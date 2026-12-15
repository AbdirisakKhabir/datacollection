-- Phase 7: Security measures. Plain phone columns stay until 20261124090000_drop_plain_phones
-- (run scripts/encrypt-existing-phones.ts in between).

-- AlterTable
ALTER TABLE `activity_logs` ADD COLUMN `hash` CHAR(64) NULL,
    ADD COLUMN `prevHash` CHAR(64) NULL,
    ADD COLUMN `seq` INTEGER NOT NULL AUTO_INCREMENT,
    ADD UNIQUE INDEX `activity_logs_seq_key`(`seq`);

-- AlterTable
ALTER TABLE `field_devices` ADD COLUMN `serverWrapKey` VARCHAR(255) NULL;

-- AlterTable
ALTER TABLE `responses` ADD COLUMN `phoneEnc` VARCHAR(255) NULL,
    ADD COLUMN `phoneHash` CHAR(64) NULL,
    ADD COLUMN `phoneLast4` VARCHAR(4) NULL;

-- AlterTable
ALTER TABLE `users` ADD COLUMN `deactivatedReason` VARCHAR(60) NULL,
    ADD COLUMN `lastActivityAt` DATETIME(3) NULL,
    ADD COLUMN `passwordChangedAt` DATETIME(3) NULL,
    ADD COLUMN `phoneEnc` VARCHAR(255) NULL,
    ADD COLUMN `phoneHash` CHAR(64) NULL,
    ADD COLUMN `phoneLast4` VARCHAR(4) NULL;

-- CreateTable
CREATE TABLE `user_sessions` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `ipAddress` VARCHAR(45) NULL,
    `userAgent` VARCHAR(255) NULL,
    `deviceHash` CHAR(64) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `lastSeenAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `expiresAt` DATETIME(3) NOT NULL,
    `stepUpAt` DATETIME(3) NULL,
    `revokedAt` DATETIME(3) NULL,
    `revokedBy` VARCHAR(40) NULL,

    INDEX `user_sessions_userId_revokedAt_idx`(`userId`, `revokedAt`),
    INDEX `user_sessions_lastSeenAt_idx`(`lastSeenAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `password_history` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `passwordHash` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `password_history_userId_createdAt_idx`(`userId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `known_devices` (
    `userId` VARCHAR(191) NOT NULL,
    `deviceHash` CHAR(64) NOT NULL,
    `firstSeen` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `lastSeen` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`userId`, `deviceHash`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `access_reviews` (
    `id` VARCHAR(191) NOT NULL,
    `startedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `dueAt` DATETIME(3) NOT NULL,
    `completedAt` DATETIME(3) NULL,
    `startedById` VARCHAR(191) NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `access_review_items` (
    `id` VARCHAR(191) NOT NULL,
    `reviewId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `roleName` VARCHAR(60) NOT NULL,
    `regions` JSON NOT NULL,
    `decision` VARCHAR(12) NULL,
    `note` VARCHAR(255) NULL,
    `decidedById` VARCHAR(191) NULL,
    `decidedAt` DATETIME(3) NULL,

    UNIQUE INDEX `access_review_items_reviewId_userId_key`(`reviewId`, `userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `security_alerts` (
    `id` VARCHAR(191) NOT NULL,
    `code` VARCHAR(40) NOT NULL,
    `severity` VARCHAR(10) NOT NULL,
    `status` VARCHAR(15) NOT NULL DEFAULT 'OPEN',
    `title` VARCHAR(200) NOT NULL,
    `details` JSON NOT NULL,
    `userId` VARCHAR(191) NULL,
    `ipAddress` VARCHAR(45) NULL,
    `dedupeKey` VARCHAR(150) NULL,
    `notes` JSON NULL,
    `handledById` VARCHAR(191) NULL,
    `resolvedAt` DATETIME(3) NULL,
    `notifiedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `security_alerts_status_severity_createdAt_idx`(`status`, `severity`, `createdAt`),
    INDEX `security_alerts_code_idx`(`code`),
    INDEX `security_alerts_dedupeKey_createdAt_idx`(`dedupeKey`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `emergency_switches` (
    `key` VARCHAR(40) NOT NULL,
    `isOn` BOOLEAN NOT NULL DEFAULT false,
    `reason` VARCHAR(255) NULL,
    `changedById` VARCHAR(191) NULL,
    `changedAt` DATETIME(3) NULL,

    PRIMARY KEY (`key`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `export_approvals` (
    `id` VARCHAR(191) NOT NULL,
    `requestedById` VARCHAR(191) NOT NULL,
    `scope` JSON NOT NULL,
    `reason` VARCHAR(255) NOT NULL,
    `status` VARCHAR(10) NOT NULL DEFAULT 'PENDING',
    `decidedById` VARCHAR(191) NULL,
    `decidedAt` DATETIME(3) NULL,
    `expiresAt` DATETIME(3) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `export_approvals_status_idx`(`status`),
    INDEX `export_approvals_requestedById_status_idx`(`requestedById`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `export_downloads` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `fileKey` VARCHAR(255) NOT NULL,
    `filename` VARCHAR(200) NOT NULL,
    `contentType` VARCHAR(120) NOT NULL,
    `rows` INTEGER NOT NULL DEFAULT 0,
    `expiresAt` DATETIME(3) NOT NULL,
    `usedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `export_downloads_expiresAt_idx`(`expiresAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `security_task_logs` (
    `id` VARCHAR(191) NOT NULL,
    `task` VARCHAR(60) NOT NULL,
    `doneById` VARCHAR(191) NOT NULL,
    `note` VARCHAR(500) NULL,
    `doneAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `security_task_logs_task_doneAt_idx`(`task`, `doneAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `log_chain_head` (
    `id` INTEGER NOT NULL,
    `lastSeq` INTEGER NOT NULL DEFAULT 0,
    `hash` CHAR(64) NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `security_events` (
    `id` VARCHAR(191) NOT NULL,
    `kind` VARCHAR(30) NOT NULL,
    `userId` VARCHAR(191) NULL,
    `ipAddress` VARCHAR(45) NULL,
    `subject` VARCHAR(190) NULL,
    `data` JSON NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `security_events_kind_createdAt_idx`(`kind`, `createdAt`),
    INDEX `security_events_ipAddress_kind_createdAt_idx`(`ipAddress`, `kind`, `createdAt`),
    INDEX `security_events_userId_kind_createdAt_idx`(`userId`, `kind`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `responses_surveyId_phoneHash_idx` ON `responses`(`surveyId`, `phoneHash`);

-- CreateIndex
CREATE INDEX `responses_phoneHash_idx` ON `responses`(`phoneHash`);

-- CreateIndex
CREATE UNIQUE INDEX `users_phoneHash_key` ON `users`(`phoneHash`);

-- AddForeignKey
ALTER TABLE `user_sessions` ADD CONSTRAINT `user_sessions_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `password_history` ADD CONSTRAINT `password_history_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `access_review_items` ADD CONSTRAINT `access_review_items_reviewId_fkey` FOREIGN KEY (`reviewId`) REFERENCES `access_reviews`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;


-- The chain head (one row) and the new permission module, Admin gets View.
INSERT INTO `log_chain_head` (`id`, `lastSeq`, `hash`) VALUES (1, 0, NULL);
INSERT IGNORE INTO `permissions` (`id`, `name`, `module`, `action`) VALUES
  (CONCAT('c', SUBSTRING(MD5(RAND()), 1, 24)), 'security.view', 'security', 'view'),
  (CONCAT('c', SUBSTRING(MD5(UUID()), 1, 24)), 'security.update', 'security', 'update');
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`)
  SELECT r.`id`, p.`id` FROM `roles` r JOIN `permissions` p ON p.`name` IN ('security.view', 'security.update') WHERE r.`isLocked` = true;
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`)
  SELECT r.`id`, p.`id` FROM `roles` r JOIN `permissions` p ON p.`name` = 'security.view' WHERE r.`name` = 'Admin';
