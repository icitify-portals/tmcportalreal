-- Add custom per-department KPI criteria and dynamic KPI scores
ALTER TABLE `programme_departments`
    ADD COLUMN `kpiCriteria` JSON NULL;

ALTER TABLE `programme_department_assessments`
    ADD COLUMN `kpiScores` JSON NULL;

-- Enhance camp visitor management with face photo capture, expected exit time, and overnight stay exemption
ALTER TABLE `programme_visitors`
    ADD COLUMN `photoUrl` MEDIUMTEXT NULL,
    ADD COLUMN `expectedExitTime` TIMESTAMP(3) NULL,
    ADD COLUMN `overnightApproved` BOOLEAN DEFAULT FALSE,
    ADD COLUMN `overnightReason` TEXT NULL,
    ADD COLUMN `overnightApprovedBy` VARCHAR(255) NULL;
