-- Field uploads wait for their interview; grid selections keep their row in the covering index.

-- DropIndex
DROP INDEX `answer_selections_responseId_questionKey_optionKey_idx` ON `answer_selections`;

-- AlterTable
ALTER TABLE `response_files` ADD COLUMN `clientResponseId` VARCHAR(64) NULL,
    ADD COLUMN `deviceId` VARCHAR(191) NULL,
    MODIFY `responseId` VARCHAR(191) NULL;

-- CreateIndex
CREATE INDEX `answer_selections_responseId_questionKey_optionKey_rowKey_idx` ON `answer_selections`(`responseId`, `questionKey`, `optionKey`, `rowKey`);

-- CreateIndex
CREATE INDEX `response_files_deviceId_clientResponseId_idx` ON `response_files`(`deviceId`, `clientResponseId`);

-- CreateIndex
CREATE INDEX `response_files_createdAt_idx` ON `response_files`(`createdAt`);

