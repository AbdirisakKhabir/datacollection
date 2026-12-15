-- AlterTable
ALTER TABLE `responses` ADD COLUMN `assignmentId` VARCHAR(191) NULL,
    ADD COLUMN `clientResponseId` VARCHAR(36) NULL,
    ADD COLUMN `clockOffsetSec` INTEGER NULL,
    ADD COLUMN `collectedById` VARCHAR(191) NULL,
    ADD COLUMN `deviceStartedAt` DATETIME(3) NULL,
    ADD COLUMN `fieldDeviceId` VARCHAR(191) NULL,
    ADD COLUMN `gpsEndAccuracyM` INTEGER NULL,
    ADD COLUMN `gpsEndLat` DECIMAL(9, 6) NULL,
    ADD COLUMN `gpsEndLng` DECIMAL(9, 6) NULL,
    ADD COLUMN `gpsStartAccuracyM` INTEGER NULL,
    ADD COLUMN `gpsStartLat` DECIMAL(9, 6) NULL,
    ADD COLUMN `gpsStartLng` DECIMAL(9, 6) NULL,
    ADD COLUMN `receivedAt` DATETIME(3) NULL,
    ADD COLUMN `stopReason` VARCHAR(60) NULL;

-- CreateTable
CREATE TABLE `field_assignments` (
    `id` VARCHAR(191) NOT NULL,
    `batchId` VARCHAR(30) NULL,
    `surveyId` VARCHAR(191) NOT NULL,
    `agentId` VARCHAR(191) NOT NULL,
    `regionId` VARCHAR(191) NOT NULL,
    `areaName` VARCHAR(150) NOT NULL,
    `areaLat` DECIMAL(9, 6) NULL,
    `areaLng` DECIMAL(9, 6) NULL,
    `areaRadiusM` INTEGER NULL,
    `target` INTEGER NOT NULL,
    `completedCount` INTEGER NOT NULL DEFAULT 0,
    `startDate` DATE NOT NULL,
    `endDate` DATE NOT NULL,
    `gpsMode` ENUM('OFF', 'OPTIONAL', 'REQUIRED') NOT NULL DEFAULT 'REQUIRED',
    `instructions` TEXT NULL,
    `status` ENUM('NOT_STARTED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED') NOT NULL DEFAULT 'NOT_STARTED',
    `createdById` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `field_assignments_agentId_status_idx`(`agentId`, `status`),
    INDEX `field_assignments_surveyId_idx`(`surveyId`),
    INDEX `field_assignments_regionId_idx`(`regionId`),
    INDEX `field_assignments_batchId_idx`(`batchId`),
    INDEX `field_assignments_updatedAt_idx`(`updatedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `field_devices` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `userAgent` VARCHAR(255) NULL,
    `appVersion` VARCHAR(20) NULL,
    `tokenHash` CHAR(64) NOT NULL,
    `prevTokenHash` CHAR(64) NULL,
    `prevTokenUntil` DATETIME(3) NULL,
    `tokenExpiresAt` DATETIME(3) NOT NULL,
    `sessionVersion` INTEGER NOT NULL DEFAULT 0,
    `status` ENUM('ACTIVE', 'SIGN_OUT_PENDING', 'SIGNED_OUT', 'BLOCKED') NOT NULL DEFAULT 'ACTIVE',
    `waitingCount` INTEGER NOT NULL DEFAULT 0,
    `storageUsedMb` INTEGER NULL,
    `clockOffsetSec` INTEGER NULL,
    `firstSeenAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `lastSeenAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `lastSyncAt` DATETIME(3) NULL,

    UNIQUE INDEX `field_devices_tokenHash_key`(`tokenHash`),
    INDEX `field_devices_userId_status_idx`(`userId`, `status`),
    INDEX `field_devices_prevTokenHash_idx`(`prevTokenHash`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `field_upload_issues` (
    `id` VARCHAR(191) NOT NULL,
    `deviceId` VARCHAR(191) NOT NULL,
    `agentId` VARCHAR(191) NOT NULL,
    `clientResponseId` VARCHAR(36) NOT NULL,
    `reason` VARCHAR(40) NOT NULL,
    `payload` JSON NOT NULL,
    `status` VARCHAR(10) NOT NULL DEFAULT 'OPEN',
    `resolvedById` VARCHAR(191) NULL,
    `resolvedAt` DATETIME(3) NULL,
    `resolution` VARCHAR(255) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `field_upload_issues_clientResponseId_key`(`clientResponseId`),
    INDEX `field_upload_issues_status_idx`(`status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `field_sync_logs` (
    `id` VARCHAR(191) NOT NULL,
    `deviceId` VARCHAR(191) NOT NULL,
    `received` INTEGER NOT NULL,
    `accepted` INTEGER NOT NULL,
    `duplicates` INTEGER NOT NULL,
    `refused` INTEGER NOT NULL,
    `durationMs` INTEGER NOT NULL,
    `appVersion` VARCHAR(20) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `field_sync_logs_deviceId_createdAt_idx`(`deviceId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE UNIQUE INDEX `responses_clientResponseId_key` ON `responses`(`clientResponseId`);

-- CreateIndex
CREATE INDEX `responses_assignmentId_idx` ON `responses`(`assignmentId`);

-- CreateIndex
CREATE INDEX `responses_collectedById_completedAt_idx` ON `responses`(`collectedById`, `completedAt`);

-- AddForeignKey
ALTER TABLE `responses` ADD CONSTRAINT `responses_assignmentId_fkey` FOREIGN KEY (`assignmentId`) REFERENCES `field_assignments`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `responses` ADD CONSTRAINT `responses_collectedById_fkey` FOREIGN KEY (`collectedById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `responses` ADD CONSTRAINT `responses_fieldDeviceId_fkey` FOREIGN KEY (`fieldDeviceId`) REFERENCES `field_devices`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `field_assignments` ADD CONSTRAINT `field_assignments_surveyId_fkey` FOREIGN KEY (`surveyId`) REFERENCES `surveys`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `field_assignments` ADD CONSTRAINT `field_assignments_agentId_fkey` FOREIGN KEY (`agentId`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `field_assignments` ADD CONSTRAINT `field_assignments_regionId_fkey` FOREIGN KEY (`regionId`) REFERENCES `regions`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `field_assignments` ADD CONSTRAINT `field_assignments_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `field_devices` ADD CONSTRAINT `field_devices_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

