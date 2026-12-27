import dotenv from "dotenv"
import mysql from "mysql2/promise"

dotenv.config({ path: ".env.local" })
dotenv.config({ path: ".env" })

async function addColumnIfMissing(conn, table, column, definition) {
    const [rows] = await conn.query(
        `SELECT COUNT(*) AS cnt FROM information_schema.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
        [table, column]
    )
    if (Number(rows[0]?.cnt || 0) === 0) {
        await conn.query(`ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` ${definition}`)
        console.log(`  + Added column ${table}.${column}`)
    }
}

async function run() {
    const url = process.env.DATABASE_URL
    if (!url) {
        throw new Error("DATABASE_URL is not set in .env.local or .env")
    }

    const conn = await mysql.createConnection({ uri: url, connectTimeout: 10000 })
    const u = new URL(url)
    console.log(`Connected to MySQL ${u.hostname}:${u.port || "3306"}${u.pathname}`)

    // 1. Multi-Zone Camp Operations
    await conn.query(`
        CREATE TABLE IF NOT EXISTS \`programme_camp_zones\` (
            \`id\` varchar(255) NOT NULL PRIMARY KEY,
            \`programmeId\` varchar(255) NOT NULL,
            \`code\` varchar(50) NOT NULL,
            \`name\` varchar(255) NOT NULL,
            \`venueName\` varchar(255) NULL,
            \`address\` text NULL,
            \`state\` varchar(100) NULL,
            \`contactPhone\` varchar(100) NULL,
            \`nextActionTicker\` text NULL,
            \`assignedStates\` json NULL,
            \`isActive\` boolean DEFAULT true,
            \`sortOrder\` int DEFAULT 0,
            \`createdAt\` timestamp(3) DEFAULT CURRENT_TIMESTAMP(3),
            \`updatedAt\` timestamp(3) DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
            INDEX \`idx_camp_zones_prog\` (\`programmeId\`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `)

    await conn.query(`
        CREATE TABLE IF NOT EXISTS \`programme_camp_zone_officers\` (
            \`id\` varchar(255) NOT NULL PRIMARY KEY,
            \`programmeId\` varchar(255) NOT NULL,
            \`campZoneId\` varchar(255) NOT NULL,
            \`userId\` varchar(255) NOT NULL,
            \`role\` varchar(50) NOT NULL DEFAULT 'ZONE_COORDINATOR',
            \`assignedBy\` varchar(255) NULL,
            \`createdAt\` timestamp(3) DEFAULT CURRENT_TIMESTAMP(3),
            INDEX \`idx_camp_zone_off_prog\` (\`programmeId\`),
            INDEX \`idx_camp_zone_off_zone\` (\`campZoneId\`),
            INDEX \`idx_camp_zone_off_user\` (\`userId\`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `)

    // 2. Payment Resolution Audit Log
    await conn.query(`
        CREATE TABLE IF NOT EXISTS \`programme_payment_resolutions\` (
            \`id\` varchar(255) NOT NULL PRIMARY KEY,
            \`programmeId\` varchar(255) NOT NULL,
            \`adminUserId\` varchar(255) NOT NULL,
            \`targetType\` varchar(30) NOT NULL,
            \`targetId\` varchar(255) NOT NULL,
            \`action\` varchar(80) NOT NULL,
            \`amountDelta\` decimal(12,2) DEFAULT 0.00,
            \`paymentReference\` varchar(255) NULL,
            \`reason\` text NULL,
            \`beforeJson\` json NULL,
            \`afterJson\` json NULL,
            \`createdAt\` timestamp(3) DEFAULT CURRENT_TIMESTAMP(3),
            INDEX \`idx_prog_pay_res_prog\` (\`programmeId\`),
            INDEX \`idx_prog_pay_res_target\` (\`targetType\`, \`targetId\`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `)

    // 3. Digital Camp Clinic & Pharmacy Queue
    await conn.query(`
        CREATE TABLE IF NOT EXISTS \`programme_clinic_visits\` (
            \`id\` varchar(255) NOT NULL PRIMARY KEY,
            \`programmeId\` varchar(255) NOT NULL,
            \`campZoneId\` varchar(255) NULL,
            \`registrationId\` varchar(255) NULL,
            \`userId\` varchar(255) NULL,
            \`queueCode\` varchar(40) NOT NULL,
            \`queueSequence\` int NOT NULL DEFAULT 1,
            \`visitDate\` varchar(10) NOT NULL,
            \`patientName\` varchar(255) NOT NULL,
            \`patientEmail\` varchar(255) NULL,
            \`patientPhone\` varchar(100) NULL,
            \`gender\` varchar(30) NULL,
            \`age\` varchar(20) NULL,
            \`priority\` varchar(20) NOT NULL DEFAULT 'NORMAL',
            \`status\` varchar(40) NOT NULL DEFAULT 'WAITING_FOR_DOCTOR',
            \`vitals\` json NULL,
            \`complaint\` text NULL,
            \`clinicalNotes\` text NULL,
            \`diagnosis\` text NULL,
            \`prescriptions\` json NULL,
            \`pharmacyNotes\` text NULL,
            \`notifyEmail\` boolean DEFAULT true,
            \`notifySms\` boolean DEFAULT false,
            \`doctorId\` varchar(255) NULL,
            \`doctorName\` varchar(255) NULL,
            \`pharmacistId\` varchar(255) NULL,
            \`pharmacistName\` varchar(255) NULL,
            \`checkedInAt\` timestamp(3) DEFAULT CURRENT_TIMESTAMP(3),
            \`consultationStartedAt\` timestamp(3) NULL,
            \`sentToPharmacyAt\` timestamp(3) NULL,
            \`readyForPickupAt\` timestamp(3) NULL,
            \`dispensedAt\` timestamp(3) NULL,
            \`createdAt\` timestamp(3) DEFAULT CURRENT_TIMESTAMP(3),
            \`updatedAt\` timestamp(3) DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
            INDEX \`idx_clinic_prog\` (\`programmeId\`),
            INDEX \`idx_clinic_zone\` (\`campZoneId\`),
            INDEX \`idx_clinic_status\` (\`programmeId\`, \`status\`),
            INDEX \`idx_clinic_code\` (\`programmeId\`, \`queueCode\`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `)

    // 4. Camp Ops Core Tables (Schedules, Meals, Observations, Visitors, Gate Passes, Vendors, Departments, Comms, Virtual)
    await conn.query(`
        CREATE TABLE IF NOT EXISTS \`programme_schedules\` (
            \`id\` varchar(255) NOT NULL PRIMARY KEY,
            \`programmeId\` varchar(255) NOT NULL,
            \`campZoneId\` varchar(255) NULL,
            \`campClassId\` varchar(255) NULL,
            \`dayNumber\` int NOT NULL DEFAULT 1,
            \`date\` varchar(100) NULL,
            \`startTime\` varchar(50) NOT NULL,
            \`endTime\` varchar(50) NULL,
            \`title\` varchar(255) NOT NULL,
            \`speaker\` varchar(255) NULL,
            \`venue\` varchar(255) NULL,
            \`category\` varchar(100) DEFAULT 'LECTURE',
            \`description\` text NULL,
            \`isCurrentSession\` boolean DEFAULT false,
            \`displayOrder\` int DEFAULT 0,
            \`createdAt\` timestamp(3) DEFAULT CURRENT_TIMESTAMP(3),
            \`updatedAt\` timestamp(3) DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
            INDEX \`idx_prog_sched_prog\` (\`programmeId\`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `)

    await conn.query(`
        CREATE TABLE IF NOT EXISTS \`programme_meal_schedules\` (
            \`id\` varchar(255) NOT NULL PRIMARY KEY,
            \`programmeId\` varchar(255) NOT NULL,
            \`campZoneId\` varchar(255) NULL,
            \`campClassId\` varchar(255) NULL,
            \`dayNumber\` int NOT NULL DEFAULT 1,
            \`date\` varchar(100) NULL,
            \`mealType\` varchar(50) NOT NULL,
            \`menuTitle\` varchar(255) NOT NULL,
            \`description\` text NULL,
            \`servingTime\` varchar(100) NULL,
            \`venue\` varchar(255) DEFAULT 'Main Dining Hall',
            \`isActive\` boolean DEFAULT true,
            \`createdBy\` varchar(255) NULL,
            \`createdAt\` timestamp(3) DEFAULT CURRENT_TIMESTAMP(3),
            \`updatedAt\` timestamp(3) DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
            INDEX \`idx_prog_meals_prog\` (\`programmeId\`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `)

    await conn.query(`
        CREATE TABLE IF NOT EXISTS \`programme_meal_ratings\` (
            \`id\` varchar(255) NOT NULL PRIMARY KEY,
            \`mealScheduleId\` varchar(255) NOT NULL,
            \`programmeId\` varchar(255) NOT NULL,
            \`campZoneId\` varchar(255) NULL,
            \`registrationId\` varchar(255) NULL,
            \`userId\` varchar(255) NULL,
            \`raterName\` varchar(255) NULL,
            \`rating\` int NOT NULL,
            \`tasteRating\` int NULL,
            \`portionRating\` int NULL,
            \`timingRating\` int NULL,
            \`hygieneRating\` int NULL,
            \`comment\` text NULL,
            \`createdAt\` timestamp(3) DEFAULT CURRENT_TIMESTAMP(3),
            INDEX \`idx_meal_ratings_meal\` (\`mealScheduleId\`),
            INDEX \`idx_meal_ratings_prog\` (\`programmeId\`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `)

    await conn.query(`
        CREATE TABLE IF NOT EXISTS \`programme_camp_observations\` (
            \`id\` varchar(255) NOT NULL PRIMARY KEY,
            \`programmeId\` varchar(255) NOT NULL,
            \`campZoneId\` varchar(255) NULL,
            \`registrationId\` varchar(255) NULL,
            \`userId\` varchar(255) NULL,
            \`submitterName\` varchar(255) NULL,
            \`isAnonymous\` boolean DEFAULT false,
            \`category\` varchar(100) NOT NULL,
            \`title\` varchar(255) NOT NULL,
            \`description\` text NOT NULL,
            \`urgency\` varchar(50) DEFAULT 'MEDIUM',
            \`status\` varchar(50) DEFAULT 'PENDING',
            \`adminNotes\` text NULL,
            \`actionTaken\` text NULL,
            \`resolvedBy\` varchar(255) NULL,
            \`resolvedAt\` timestamp(3) NULL,
            \`createdAt\` timestamp(3) DEFAULT CURRENT_TIMESTAMP(3),
            \`updatedAt\` timestamp(3) DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
            INDEX \`idx_camp_obs_prog\` (\`programmeId\`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `)

    await conn.query(`
        CREATE TABLE IF NOT EXISTS \`programme_visitors\` (
            \`id\` varchar(255) NOT NULL PRIMARY KEY,
            \`programmeId\` varchar(255) NOT NULL,
            \`campZoneId\` varchar(255) NULL,
            \`visitorName\` varchar(255) NOT NULL,
            \`phoneNumber\` varchar(50) NOT NULL,
            \`email\` varchar(255) NULL,
            \`organization\` varchar(255) NULL,
            \`purpose\` varchar(255) NOT NULL,
            \`hostDelegateName\` varchar(255) NULL,
            \`hostDelegatePhone\` varchar(50) NULL,
            \`tagNumber\` varchar(50) NULL,
            \`photoUrl\` mediumtext NULL,
            \`checkInTime\` timestamp(3) DEFAULT CURRENT_TIMESTAMP(3),
            \`expectedExitTime\` timestamp(3) NULL,
            \`checkOutTime\` timestamp(3) NULL,
            \`overnightApproved\` boolean DEFAULT false,
            \`overnightReason\` text NULL,
            \`overnightApprovedBy\` varchar(255) NULL,
            \`status\` varchar(50) DEFAULT 'CHECKED_IN',
            \`securityNotes\` text NULL,
            \`checkedInBy\` varchar(255) NULL,
            \`checkedOutBy\` varchar(255) NULL,
            \`createdAt\` timestamp(3) DEFAULT CURRENT_TIMESTAMP(3),
            \`updatedAt\` timestamp(3) DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
            INDEX \`idx_prog_visitors_prog\` (\`programmeId\`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `)

    await conn.query(`
        CREATE TABLE IF NOT EXISTS \`programme_gate_passes\` (
            \`id\` varchar(255) NOT NULL PRIMARY KEY,
            \`programmeId\` varchar(255) NOT NULL,
            \`campZoneId\` varchar(255) NULL,
            \`registrationId\` varchar(255) NULL,
            \`requestCode\` varchar(64) NULL,
            \`requesterUserId\` varchar(255) NULL,
            \`delegateName\` varchar(255) NOT NULL,
            \`phoneNumber\` varchar(50) NOT NULL,
            \`delegateEmail\` varchar(255) NULL,
            \`state\` varchar(255) NULL,
            \`localGovernment\` varchar(255) NULL,
            \`branch\` varchar(255) NULL,
            \`exitType\` varchar(32) DEFAULT 'TEMPORARY',
            \`passNumber\` varchar(50) NOT NULL,
            \`reason\` varchar(255) NOT NULL,
            \`destination\` varchar(255) NOT NULL,
            \`requestedExitTime\` timestamp(3) NULL,
            \`exitTime\` timestamp(3) DEFAULT CURRENT_TIMESTAMP(3),
            \`expectedReturnTime\` timestamp(3) NULL,
            \`actualReturnTime\` timestamp(3) NULL,
            \`status\` varchar(50) DEFAULT 'PENDING_WAKIL',
            \`wakilApprovedBy\` varchar(255) NULL,
            \`wakilApprovedByUserId\` varchar(255) NULL,
            \`wakilApprovedAt\` timestamp(3) NULL,
            \`wakilNotes\` text NULL,
            \`permitNumber\` varchar(64) NULL,
            \`permitIssuedBy\` varchar(255) NULL,
            \`permitIssuedByUserId\` varchar(255) NULL,
            \`permitIssuedAt\` timestamp(3) NULL,
            \`securityNotes\` text NULL,
            \`approvedBy\` varchar(255) NULL,
            \`securityOfficerExit\` varchar(255) NULL,
            \`securityOfficerReturn\` varchar(255) NULL,
            \`rejectionReason\` text NULL,
            \`rejectedBy\` varchar(255) NULL,
            \`rejectedAt\` timestamp(3) NULL,
            \`notes\` text NULL,
            \`createdAt\` timestamp(3) DEFAULT CURRENT_TIMESTAMP(3),
            \`updatedAt\` timestamp(3) DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
            INDEX \`idx_prog_gate_prog\` (\`programmeId\`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `)

    await conn.query(`
        CREATE TABLE IF NOT EXISTS \`programme_vendors\` (
            \`id\` varchar(255) NOT NULL PRIMARY KEY,
            \`programmeId\` varchar(255) NOT NULL,
            \`campZoneId\` varchar(255) NULL,
            \`applicantUserId\` varchar(255) NULL,
            \`applicationCode\` varchar(64) NULL,
            \`businessName\` varchar(255) NOT NULL,
            \`ownerName\` varchar(255) NOT NULL,
            \`phoneNumber\` varchar(50) NOT NULL,
            \`whatsappNumber\` varchar(50) NULL,
            \`email\` varchar(255) NULL,
            \`category\` varchar(100) NOT NULL,
            \`goodsToSell\` text NULL,
            \`spaceType\` varchar(100) DEFAULT 'STANDARD_STALL',
            \`description\` text NULL,
            \`acceptedTerms\` boolean DEFAULT false,
            \`acceptedIslamicEtiquette\` boolean DEFAULT false,
            \`undertakingSignatory\` varchar(255) NULL,
            \`undertakingSignedAt\` timestamp(3) NULL,
            \`applicationStatus\` varchar(50) DEFAULT 'PENDING_REVIEW',
            \`assignedOfficerName\` varchar(255) NULL,
            \`reviewedBy\` varchar(255) NULL,
            \`reviewedAt\` timestamp(3) NULL,
            \`reviewNotes\` text NULL,
            \`rejectionReason\` text NULL,
            \`stallNumber\` varchar(50) NULL,
            \`feeAmount\` decimal(10,2) DEFAULT 0.00,
            \`feePaid\` decimal(10,2) DEFAULT 0.00,
            \`paymentStatus\` varchar(50) DEFAULT 'PENDING',
            \`paymentReference\` varchar(255) NULL,
            \`paidAt\` timestamp(3) NULL,
            \`allocationCode\` varchar(64) NULL,
            \`licenceNumber\` varchar(64) NULL,
            \`licenceIssuedAt\` timestamp(3) NULL,
            \`licenceIssuedBy\` varchar(255) NULL,
            \`securityClearance\` varchar(50) DEFAULT 'PENDING',
            \`registeredBy\` varchar(255) NULL,
            \`createdAt\` timestamp(3) DEFAULT CURRENT_TIMESTAMP(3),
            \`updatedAt\` timestamp(3) DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
            INDEX \`idx_prog_vendors_prog\` (\`programmeId\`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `)

    await conn.query(`
        CREATE TABLE IF NOT EXISTS \`programme_departments\` (
            \`id\` varchar(255) NOT NULL PRIMARY KEY,
            \`programmeId\` varchar(255) NOT NULL,
            \`campZoneId\` varchar(255) NULL,
            \`name\` varchar(255) NOT NULL,
            \`code\` varchar(50) NOT NULL,
            \`description\` text NULL,
            \`leadOfficerName\` varchar(255) NULL,
            \`leadOfficerPhone\` varchar(50) NULL,
            \`leadOfficerEmail\` varchar(255) NULL,
            \`kpiCriteria\` json NULL,
            \`displayOrder\` int DEFAULT 0,
            \`status\` varchar(50) DEFAULT 'ACTIVE',
            \`createdAt\` timestamp(3) DEFAULT CURRENT_TIMESTAMP(3),
            \`updatedAt\` timestamp(3) DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
            INDEX \`idx_prog_depts_prog\` (\`programmeId\`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `)

    await conn.query(`
        CREATE TABLE IF NOT EXISTS \`programme_department_assessments\` (
            \`id\` varchar(255) NOT NULL PRIMARY KEY,
            \`programmeId\` varchar(255) NOT NULL,
            \`campZoneId\` varchar(255) NULL,
            \`departmentId\` varchar(255) NOT NULL,
            \`registrationId\` varchar(255) NULL,
            \`userId\` varchar(255) NULL,
            \`evaluatorName\` varchar(255) NULL,
            \`overallRating\` int NOT NULL,
            \`efficiencyRating\` int NULL,
            \`serviceRating\` int NULL,
            \`conductRating\` int NULL,
            \`impactRating\` int NULL,
            \`kpiScores\` json NULL,
            \`commendation\` text NULL,
            \`areasOfImprovement\` text NULL,
            \`createdAt\` timestamp(3) DEFAULT CURRENT_TIMESTAMP(3),
            INDEX \`idx_dept_assess_prog\` (\`programmeId\`),
            INDEX \`idx_dept_assess_dept\` (\`departmentId\`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `)

    await conn.query(`
        CREATE TABLE IF NOT EXISTS \`programme_department_reviews\` (
            \`id\` varchar(255) NOT NULL PRIMARY KEY,
            \`programmeId\` varchar(255) NOT NULL,
            \`campZoneId\` varchar(255) NULL,
            \`departmentId\` varchar(255) NOT NULL,
            \`reviewingCommitteeName\` varchar(255) NOT NULL,
            \`reviewerUserId\` varchar(255) NULL,
            \`delegateAverageScore\` decimal(5,2) DEFAULT 0.00,
            \`committeeScore\` decimal(5,2) DEFAULT 0.00,
            \`finalWeightedScore\` decimal(5,2) DEFAULT 0.00,
            \`performanceTier\` varchar(50) DEFAULT 'SATISFACTORY',
            \`strengths\` text NULL,
            \`weaknesses\` text NULL,
            \`actionableRecommendations\` text NULL,
            \`status\` varchar(50) DEFAULT 'DRAFT',
            \`finalizedAt\` timestamp(3) NULL,
            \`createdAt\` timestamp(3) DEFAULT CURRENT_TIMESTAMP(3),
            \`updatedAt\` timestamp(3) DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
            INDEX \`idx_dept_rev_prog\` (\`programmeId\`),
            INDEX \`idx_dept_rev_dept\` (\`departmentId\`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `)

    await conn.query(`
        CREATE TABLE IF NOT EXISTS \`programme_department_activity_logs\` (
            \`id\` varchar(255) NOT NULL PRIMARY KEY,
            \`programmeId\` varchar(255) NOT NULL,
            \`campZoneId\` varchar(255) NULL,
            \`departmentId\` varchar(255) NOT NULL,
            \`activityDate\` timestamp(3) DEFAULT CURRENT_TIMESTAMP(3),
            \`title\` varchar(255) NOT NULL,
            \`activityType\` varchar(50) DEFAULT 'DAILY_LOG',
            \`officerInCharge\` varchar(255) NULL,
            \`summary\` text NOT NULL,
            \`actionItems\` text NULL,
            \`challengesEncountered\` text NULL,
            \`attachmentsUrl\` varchar(500) NULL,
            \`createdAt\` timestamp(3) DEFAULT CURRENT_TIMESTAMP(3),
            \`updatedAt\` timestamp(3) DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
            INDEX \`idx_dept_log_prog\` (\`programmeId\`),
            INDEX \`idx_dept_log_dept\` (\`departmentId\`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `)

    await conn.query(`
        CREATE TABLE IF NOT EXISTS \`programme_announcements\` (
            \`id\` varchar(255) NOT NULL PRIMARY KEY,
            \`programmeId\` varchar(255) NOT NULL,
            \`campZoneId\` varchar(255) NULL,
            \`title\` varchar(255) NOT NULL,
            \`content\` text NOT NULL,
            \`category\` varchar(50) DEFAULT 'GENERAL',
            \`priority\` varchar(50) DEFAULT 'NORMAL',
            \`targetAudience\` varchar(100) DEFAULT 'ALL_DELEGATES',
            \`attachmentUrl\` varchar(500) NULL,
            \`authorName\` varchar(255) NULL,
            \`isPinned\` boolean DEFAULT false,
            \`createdAt\` timestamp(3) DEFAULT CURRENT_TIMESTAMP(3),
            \`updatedAt\` timestamp(3) DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
            INDEX \`idx_prog_ann_prog\` (\`programmeId\`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `)

    await conn.query(`
        CREATE TABLE IF NOT EXISTS \`programme_channel_messages\` (
            \`id\` varchar(255) NOT NULL PRIMARY KEY,
            \`programmeId\` varchar(255) NOT NULL,
            \`campZoneId\` varchar(255) NULL,
            \`channelType\` varchar(50) NOT NULL,
            \`channelKey\` varchar(100) NOT NULL,
            \`channelLabel\` varchar(255) NOT NULL,
            \`senderId\` varchar(255) NULL,
            \`senderName\` varchar(255) NOT NULL,
            \`senderRole\` varchar(100) NULL,
            \`content\` text NOT NULL,
            \`isPinned\` boolean DEFAULT false,
            \`attachmentUrl\` varchar(500) NULL,
            \`createdAt\` timestamp(3) DEFAULT CURRENT_TIMESTAMP(3),
            INDEX \`idx_prog_chan_prog\` (\`programmeId\`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `)

    await conn.query(`
        CREATE TABLE IF NOT EXISTS \`programme_virtual_configs\` (
            \`id\` varchar(255) NOT NULL PRIMARY KEY,
            \`programmeId\` varchar(255) NOT NULL,
            \`campZoneId\` varchar(255) NULL,
            \`streamStatus\` varchar(50) DEFAULT 'LIVE',
            \`videoStreamUrl\` varchar(500) NULL,
            \`audioStreamUrl\` varchar(500) NULL,
            \`zoomOrMeetUrl\` varchar(500) NULL,
            \`currentSessionTitle\` varchar(255) NULL,
            \`currentSpeaker\` varchar(255) NULL,
            \`welcomeNote\` text NULL,
            \`updatedAt\` timestamp(3) DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
            INDEX \`idx_prog_vcfg_prog\` (\`programmeId\`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `)

    await conn.query(`
        CREATE TABLE IF NOT EXISTS \`programme_virtual_checkins\` (
            \`id\` varchar(255) NOT NULL PRIMARY KEY,
            \`programmeId\` varchar(255) NOT NULL,
            \`campZoneId\` varchar(255) NULL,
            \`registrationId\` varchar(255) NULL,
            \`delegateName\` varchar(255) NOT NULL,
            \`emailOrPhone\` varchar(255) NULL,
            \`stateOrBranch\` varchar(255) NULL,
            \`sessionTitle\` varchar(255) NOT NULL,
            \`dayNumber\` int DEFAULT 1,
            \`checkedInAt\` timestamp(3) DEFAULT CURRENT_TIMESTAMP(3),
            INDEX \`idx_prog_vchk_prog\` (\`programmeId\`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `)

    await conn.query(`
        CREATE TABLE IF NOT EXISTS \`programme_virtual_questions\` (
            \`id\` varchar(255) NOT NULL PRIMARY KEY,
            \`programmeId\` varchar(255) NOT NULL,
            \`campZoneId\` varchar(255) NULL,
            \`sessionTitle\` varchar(255) NULL,
            \`askerName\` varchar(255) NOT NULL,
            \`stateOrBranch\` varchar(255) NULL,
            \`question\` text NOT NULL,
            \`status\` varchar(50) DEFAULT 'PENDING',
            \`answerText\` text NULL,
            \`createdAt\` timestamp(3) DEFAULT CURRENT_TIMESTAMP(3),
            INDEX \`idx_prog_vq_prog\` (\`programmeId\`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `)

    // 5. Camp Classes, Assessments, Questions, Attempts & Answers
    await conn.query(`
        CREATE TABLE IF NOT EXISTS \`programme_classes\` (
            \`id\` varchar(255) NOT NULL PRIMARY KEY,
            \`programmeId\` varchar(255) NOT NULL,
            \`code\` varchar(40) NOT NULL,
            \`name\` varchar(255) NOT NULL,
            \`description\` text NULL,
            \`language\` varchar(50) DEFAULT 'English',
            \`capacity\` int NULL,
            \`isActive\` boolean DEFAULT true,
            \`sortOrder\` int DEFAULT 0,
            \`createdAt\` timestamp(3) DEFAULT CURRENT_TIMESTAMP(3),
            \`updatedAt\` timestamp(3) DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
            INDEX \`idx_prog_classes_prog\` (\`programmeId\`),
            UNIQUE KEY \`uq_prog_classes_code\` (\`programmeId\`, \`code\`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `)

    await conn.query(`
        CREATE TABLE IF NOT EXISTS \`programme_assessments\` (
            \`id\` varchar(255) NOT NULL PRIMARY KEY,
            \`programmeId\` varchar(255) NOT NULL,
            \`campClassId\` varchar(255) NULL,
            \`scheduleId\` varchar(255) NULL,
            \`title\` varchar(255) NOT NULL,
            \`description\` text NULL,
            \`type\` varchar(30) NOT NULL DEFAULT 'HYBRID',
            \`scope\` varchar(30) NOT NULL DEFAULT 'LECTURE',
            \`durationMinutes\` int DEFAULT 30,
            \`passMarkPercent\` int DEFAULT 55,
            \`weightPercent\` int DEFAULT 100,
            \`maxAttempts\` int DEFAULT 1,
            \`shuffleQuestions\` boolean DEFAULT true,
            \`isPublished\` boolean DEFAULT false,
            \`startsAt\` timestamp(3) NULL,
            \`endsAt\` timestamp(3) NULL,
            \`createdBy\` varchar(255) NULL,
            \`createdAt\` timestamp(3) DEFAULT CURRENT_TIMESTAMP(3),
            \`updatedAt\` timestamp(3) DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
            INDEX \`idx_prog_assess_prog\` (\`programmeId\`),
            INDEX \`idx_prog_assess_class\` (\`campClassId\`),
            INDEX \`idx_prog_assess_sched\` (\`scheduleId\`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `)

    await conn.query(`
        CREATE TABLE IF NOT EXISTS \`programme_assessment_questions\` (
            \`id\` varchar(255) NOT NULL PRIMARY KEY,
            \`assessmentId\` varchar(255) NOT NULL,
            \`questionType\` varchar(30) NOT NULL DEFAULT 'MCQ',
            \`prompt\` text NOT NULL,
            \`optionsJson\` json NULL,
            \`correctOptionIndex\` int NULL,
            \`modelAnswer\` text NULL,
            \`rubricKeywords\` json NULL,
            \`maxMarks\` decimal(6,2) NOT NULL DEFAULT 1.00,
            \`sortOrder\` int DEFAULT 0,
            \`createdAt\` timestamp(3) DEFAULT CURRENT_TIMESTAMP(3),
            INDEX \`idx_prog_assess_q_assess\` (\`assessmentId\`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `)

    await conn.query(`
        CREATE TABLE IF NOT EXISTS \`programme_assessment_attempts\` (
            \`id\` varchar(255) NOT NULL PRIMARY KEY,
            \`programmeId\` varchar(255) NOT NULL,
            \`assessmentId\` varchar(255) NOT NULL,
            \`registrationId\` varchar(255) NOT NULL,
            \`userId\` varchar(255) NULL,
            \`attemptNumber\` int NOT NULL DEFAULT 1,
            \`startedAt\` timestamp(3) DEFAULT CURRENT_TIMESTAMP(3),
            \`submittedAt\` timestamp(3) NULL,
            \`durationSeconds\` int DEFAULT 0,
            \`autoScore\` decimal(8,2) DEFAULT 0.00,
            \`theoryScore\` decimal(8,2) DEFAULT 0.00,
            \`totalScore\` decimal(8,2) DEFAULT 0.00,
            \`maxScore\` decimal(8,2) DEFAULT 0.00,
            \`percentage\` decimal(6,2) DEFAULT 0.00,
            \`gradingStatus\` varchar(40) NOT NULL DEFAULT 'IN_PROGRESS',
            \`passed\` boolean DEFAULT false,
            \`gradedBy\` varchar(255) NULL,
            \`gradedAt\` timestamp(3) NULL,
            INDEX \`idx_prog_att_prog\` (\`programmeId\`),
            INDEX \`idx_prog_att_assess\` (\`assessmentId\`),
            INDEX \`idx_prog_att_reg\` (\`registrationId\`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `)

    await conn.query(`
        CREATE TABLE IF NOT EXISTS \`programme_assessment_answers\` (
            \`id\` varchar(255) NOT NULL PRIMARY KEY,
            \`attemptId\` varchar(255) NOT NULL,
            \`questionId\` varchar(255) NOT NULL,
            \`selectedOptionIndex\` int NULL,
            \`theoryAnswerText\` text NULL,
            \`marksAwarded\` decimal(6,2) NULL,
            \`aiSuggestedMarks\` decimal(6,2) NULL,
            \`aiRationale\` text NULL,
            \`graderComment\` text NULL,
            \`isAutoGraded\` boolean DEFAULT false,
            \`updatedAt\` timestamp(3) DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
            INDEX \`idx_prog_ans_att\` (\`attemptId\`),
            INDEX \`idx_prog_ans_q\` (\`questionId\`),
            UNIQUE KEY \`uq_prog_ans_att_q\` (\`attemptId\`, \`questionId\`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `)

    // 6. Official Jurisdiction Letterheads & Letters
    await conn.query(`
        CREATE TABLE IF NOT EXISTS \`organization_letterheads\` (
            \`id\` varchar(255) NOT NULL PRIMARY KEY,
            \`organizationId\` varchar(255) NOT NULL,
            \`jurisdictionType\` varchar(40) NOT NULL DEFAULT 'BRANCH',
            \`displayTitle\` varchar(255) NOT NULL,
            \`bismillahText\` varchar(255) DEFAULT 'In the name of Allah, The Beneficent, The Merciful',
            \`mottoText\` varchar(255) DEFAULT 'Motto: Intansurullah Yansur''kum',
            \`addressLine1\` varchar(500) NULL,
            \`addressLine2\` varchar(500) NULL,
            \`phoneNumbers\` varchar(255) NULL,
            \`email\` varchar(255) NULL,
            \`website\` varchar(255) NULL,
            \`defaultSignatory1Name\` varchar(255) NULL,
            \`defaultSignatory1Title\` varchar(255) NULL,
            \`defaultSignatory1Image\` text NULL,
            \`defaultSignatory2Name\` varchar(255) NULL,
            \`defaultSignatory2Title\` varchar(255) NULL,
            \`defaultSignatory2Image\` text NULL,
            \`updatedBy\` varchar(255) NULL,
            \`createdAt\` timestamp(3) DEFAULT CURRENT_TIMESTAMP(3),
            \`updatedAt\` timestamp(3) DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
            UNIQUE KEY \`uq_org_letterhead_org\` (\`organizationId\`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `)

    await conn.query(`
        CREATE TABLE IF NOT EXISTS \`official_letters\` (
            \`id\` varchar(255) NOT NULL PRIMARY KEY,
            \`organizationId\` varchar(255) NOT NULL,
            \`letterheadId\` varchar(255) NULL,
            \`authorUserId\` varchar(255) NOT NULL,
            \`jurisdictionType\` varchar(40) NOT NULL DEFAULT 'BRANCH',
            \`letterheadSnapshot\` json NULL,
            \`referenceNo\` varchar(120) NULL,
            \`letterDate\` varchar(80) NULL,
            \`hijriDate\` varchar(120) NULL,
            \`recipientName\` varchar(255) NULL,
            \`recipientTitle\` varchar(255) NULL,
            \`recipientAddress\` text NULL,
            \`salutation\` varchar(255) DEFAULT 'Assalamu alaykum warahmatullahi wabarakatuh,',
            \`subject\` varchar(500) NOT NULL,
            \`bodyHtml\` text NOT NULL,
            \`closing\` varchar(255) DEFAULT 'Wassalamu alaykum,',
            \`useSecondSignatory\` boolean DEFAULT false,
            \`signatory1Name\` varchar(255) NULL,
            \`signatory1Title\` varchar(255) NULL,
            \`signatory1Image\` text NULL,
            \`signatory2Name\` varchar(255) NULL,
            \`signatory2Title\` varchar(255) NULL,
            \`signatory2Image\` text NULL,
            \`ccList\` text NULL,
            \`status\` varchar(30) NOT NULL DEFAULT 'DRAFT',
            \`shareToken\` varchar(64) NULL,
            \`createdAt\` timestamp(3) DEFAULT CURRENT_TIMESTAMP(3),
            \`updatedAt\` timestamp(3) DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
            INDEX \`idx_letters_org\` (\`organizationId\`),
            INDEX \`idx_letters_author\` (\`authorUserId\`),
            UNIQUE KEY \`uq_letters_share_token\` (\`shareToken\`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `)

    // 7. Departmental Zonal Activity Reports & Zonal Collations
    await conn.query(`
        CREATE TABLE IF NOT EXISTS \`programme_department_reports\` (
            \`id\` varchar(255) NOT NULL PRIMARY KEY,
            \`programmeId\` varchar(255) NOT NULL,
            \`campZoneId\` varchar(255) NULL,
            \`departmentId\` varchar(255) NOT NULL,
            \`status\` varchar(40) NOT NULL DEFAULT 'DRAFT',
            \`executiveSummary\` text NOT NULL,
            \`activitiesExecutedJson\` json NULL,
            \`achievements\` text NULL,
            \`challengesJson\` json NULL,
            \`nextEditionRecommendationsJson\` json NULL,
            \`resourceMetricsJson\` json NULL,
            \`attachmentsJson\` json NULL,
            \`submittedByUserId\` varchar(255) NULL,
            \`submittedByName\` varchar(255) NULL,
            \`submittedByPhone\` varchar(50) NULL,
            \`submittedAt\` timestamp(3) NULL,
            \`reviewedByUserId\` varchar(255) NULL,
            \`reviewedByName\` varchar(255) NULL,
            \`reviewedAt\` timestamp(3) NULL,
            \`reviewFeedback\` text NULL,
            \`createdAt\` timestamp(3) DEFAULT CURRENT_TIMESTAMP(3),
            \`updatedAt\` timestamp(3) DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
            INDEX \`idx_dept_rep_prog\` (\`programmeId\`),
            INDEX \`idx_dept_rep_zone\` (\`campZoneId\`),
            INDEX \`idx_dept_rep_dept\` (\`departmentId\`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `)

    await conn.query(`
        CREATE TABLE IF NOT EXISTS \`programme_zone_report_collations\` (
            \`id\` varchar(255) NOT NULL PRIMARY KEY,
            \`programmeId\` varchar(255) NOT NULL,
            \`campZoneId\` varchar(255) NULL,
            \`status\` varchar(40) NOT NULL DEFAULT 'IN_PROGRESS',
            \`zonalOverview\` text NULL,
            \`keyHighlights\` text NULL,
            \`crossDepartmentalBottlenecks\` text NULL,
            \`nextEditionRoadmap\` text NULL,
            \`collatedByUserId\` varchar(255) NULL,
            \`collatedByName\` varchar(255) NULL,
            \`collatedAt\` timestamp(3) NULL,
            \`createdAt\` timestamp(3) DEFAULT CURRENT_TIMESTAMP(3),
            \`updatedAt\` timestamp(3) DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
            INDEX \`idx_zone_col_prog\` (\`programmeId\`),
            INDEX \`idx_zone_col_zone\` (\`campZoneId\`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `)

    // 8. Missing Columns on Existing Tables
    console.log("Checking missing columns on existing tables...")
    await addColumnIfMissing(conn, "programmes", "nextActionTicker", "varchar(500) NULL")
    await addColumnIfMissing(conn, "programmes", "assessmentConfig", "json NULL")
    await addColumnIfMissing(conn, "programme_registrations", "campZoneId", "varchar(255) NULL")
    await addColumnIfMissing(conn, "programme_registrations", "campClassId", "varchar(255) NULL")
    await addColumnIfMissing(conn, "programme_registrations", "is_corporate_registration", "boolean DEFAULT false")
    await addColumnIfMissing(conn, "programme_registrations", "corporate_entity_name", "varchar(255) NULL")
    await addColumnIfMissing(conn, "programme_registrations", "delegation_size", "int DEFAULT 1")
    await addColumnIfMissing(conn, "programme_schedules", "campZoneId", "varchar(255) NULL")
    await addColumnIfMissing(conn, "programme_schedules", "campClassId", "varchar(255) NULL")
    await addColumnIfMissing(conn, "programme_meal_schedules", "campZoneId", "varchar(255) NULL")
    await addColumnIfMissing(conn, "programme_meal_schedules", "campClassId", "varchar(255) NULL")

    console.log("Schema sync complete!")
    await conn.end()
}

run().catch((err) => {
    console.error("Schema sync failed:", err)
    process.exit(1)
})
