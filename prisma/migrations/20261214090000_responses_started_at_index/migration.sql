-- The Responses list and Response report across all surveys sort and filter by start time.

-- CreateIndex
CREATE INDEX `responses_startedAt_idx` ON `responses`(`startedAt`);
