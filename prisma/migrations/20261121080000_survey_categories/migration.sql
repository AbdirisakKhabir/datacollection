-- Survey categories become a managed table. The five built-in categories are
-- created here, and existing surveys are moved from the old text column.

-- CreateTable
CREATE TABLE `survey_categories` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(60) NOT NULL,
    `description` VARCHAR(255) NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `survey_categories_name_key`(`name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Built-in categories (same names as before)
INSERT INTO `survey_categories` (`id`, `name`, `description`, `isActive`, `sortOrder`, `updatedAt`) VALUES
    ('cat_customer_satisfaction', 'Customer Satisfaction', 'How happy customers are with Telesom services.', true, 1, CURRENT_TIMESTAMP(3)),
    ('cat_network_quality', 'Network Quality', 'Coverage, call quality and internet speed.', true, 2, CURRENT_TIMESTAMP(3)),
    ('cat_product_feedback', 'Product Feedback', 'Opinions on products such as ZAAD and data bundles.', true, 3, CURRENT_TIMESTAMP(3)),
    ('cat_market_research', 'Market Research', 'Market, competitor and customer needs studies.', true, 4, CURRENT_TIMESTAMP(3)),
    ('cat_other', 'Other', NULL, true, 5, CURRENT_TIMESTAMP(3));

-- AlterTable: link surveys to a category
ALTER TABLE `surveys` ADD COLUMN `categoryId` VARCHAR(191) NULL;

UPDATE `surveys` SET `categoryId` = CONCAT('cat_', `category`)
WHERE `category` IN ('customer_satisfaction', 'network_quality', 'product_feedback', 'market_research', 'other');

ALTER TABLE `surveys` DROP COLUMN `category`;

-- CreateIndex
CREATE INDEX `surveys_categoryId_idx` ON `surveys`(`categoryId`);

-- AddForeignKey
ALTER TABLE `surveys` ADD CONSTRAINT `surveys_categoryId_fkey` FOREIGN KEY (`categoryId`) REFERENCES `survey_categories`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
