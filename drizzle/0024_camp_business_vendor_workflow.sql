-- Camp Business & Vendor Application, Review, Payment, Allocation Code, and Licensing Workflow
ALTER TABLE `programme_vendors`
    ADD COLUMN `applicantUserId` VARCHAR(255) NULL,
    ADD COLUMN `applicationCode` VARCHAR(64) NULL,
    ADD COLUMN `goodsToSell` TEXT NULL,
    ADD COLUMN `spaceType` VARCHAR(100) DEFAULT 'STANDARD_STALL',
    ADD COLUMN `acceptedTerms` BOOLEAN DEFAULT FALSE,
    ADD COLUMN `acceptedIslamicEtiquette` BOOLEAN DEFAULT FALSE,
    ADD COLUMN `undertakingSignatory` VARCHAR(255) NULL,
    ADD COLUMN `undertakingSignedAt` TIMESTAMP(3) NULL,
    ADD COLUMN `applicationStatus` VARCHAR(50) DEFAULT 'PENDING_REVIEW',
    ADD COLUMN `assignedOfficerName` VARCHAR(255) NULL,
    ADD COLUMN `reviewedBy` VARCHAR(255) NULL,
    ADD COLUMN `reviewedAt` TIMESTAMP(3) NULL,
    ADD COLUMN `reviewNotes` TEXT NULL,
    ADD COLUMN `rejectionReason` TEXT NULL,
    ADD COLUMN `feeAmount` DECIMAL(10, 2) DEFAULT 0.00,
    ADD COLUMN `paymentReference` VARCHAR(255) NULL,
    ADD COLUMN `paidAt` TIMESTAMP(3) NULL,
    ADD COLUMN `allocationCode` VARCHAR(64) NULL,
    ADD COLUMN `licenceNumber` VARCHAR(64) NULL,
    ADD COLUMN `licenceIssuedAt` TIMESTAMP(3) NULL,
    ADD COLUMN `licenceIssuedBy` VARCHAR(255) NULL;

-- Backfill any previously registered vendors as LICENSED so they remain visible in the directory
UPDATE `programme_vendors`
SET `applicationStatus` = 'LICENSED'
WHERE `applicationStatus` IS NULL OR `applicationStatus` = 'PENDING_REVIEW';
