-- DropIndex
DROP INDEX `answer_selections_responseId_idx` ON `answer_selections`;

-- CreateIndex
CREATE INDEX `answer_selections_responseId_questionKey_optionKey_idx` ON `answer_selections`(`responseId`, `questionKey`, `optionKey`);

-- CreateIndex
CREATE INDEX `answers_responseId_questionKey_status_valueNumber_idx` ON `answers`(`responseId`, `questionKey`, `status`, `valueNumber`);

