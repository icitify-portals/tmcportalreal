-- Camp Exit Procedures for Delegates:
-- Multi-stage workflow: Delegate Request -> Local Government Wakil Approval -> Security Unit Exit Permit Issuance -> Daily Reports
ALTER TABLE `programme_gate_passes`
    MODIFY COLUMN `expectedReturnTime` TIMESTAMP(3) NULL,
    ADD COLUMN `requestCode` VARCHAR(64) NULL,
    ADD COLUMN `requesterUserId` VARCHAR(255) NULL,
    ADD COLUMN `delegateEmail` VARCHAR(255) NULL,
    ADD COLUMN `state` VARCHAR(255) NULL,
    ADD COLUMN `localGovernment` VARCHAR(255) NULL,
    ADD COLUMN `branch` VARCHAR(255) NULL,
    ADD COLUMN `exitType` VARCHAR(32) DEFAULT 'TEMPORARY',
    ADD COLUMN `requestedExitTime` TIMESTAMP(3) NULL,
    ADD COLUMN `wakilApprovedBy` VARCHAR(255) NULL,
    ADD COLUMN `wakilApprovedByUserId` VARCHAR(255) NULL,
    ADD COLUMN `wakilApprovedAt` TIMESTAMP(3) NULL,
    ADD COLUMN `wakilNotes` TEXT NULL,
    ADD COLUMN `permitNumber` VARCHAR(64) NULL,
    ADD COLUMN `permitIssuedBy` VARCHAR(255) NULL,
    ADD COLUMN `permitIssuedByUserId` VARCHAR(255) NULL,
    ADD COLUMN `permitIssuedAt` TIMESTAMP(3) NULL,
    ADD COLUMN `securityNotes` TEXT NULL,
    ADD COLUMN `rejectionReason` TEXT NULL,
    ADD COLUMN `rejectedBy` VARCHAR(255) NULL,
    ADD COLUMN `rejectedAt` TIMESTAMP(3) NULL;

-- Backfill legacy issued passes with permitNumber and permitIssuedAt so they appear in daily reports
UPDATE `programme_gate_passes`
SET
    `permitNumber` = COALESCE(`permitNumber`, `passNumber`),
    `permitIssuedAt` = COALESCE(`permitIssuedAt`, `exitTime`, `createdAt`),
    `permitIssuedBy` = COALESCE(`permitIssuedBy`, `securityOfficerExit`, `approvedBy`),
    `exitType` = COALESCE(`exitType`, 'TEMPORARY')
WHERE `status` IN ('ACTIVE', 'RETURNED', 'RETURNED_LATE', 'OVERDUE');
