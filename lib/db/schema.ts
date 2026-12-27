import {
    mysqlTable,
    varchar,
    timestamp,
    text,
    mediumtext,
    int,
    boolean,
    json,
    primaryKey,
    mysqlEnum,
    decimal,
    bigint,
    uniqueIndex,
    index
} from "drizzle-orm/mysql-core";
import { relations } from "drizzle-orm";
import type { AdapterAccountType } from "next-auth/adapters";
import { sql } from "drizzle-orm";
import { v4 as uuidv4 } from 'uuid';

// Enums
export const orgLevelEnum = mysqlEnum('level', ['NATIONAL', 'STATE', 'LOCAL_GOVERNMENT', 'BRANCH']);
export const memberStatusEnum = mysqlEnum('status', ['PENDING', 'RECOMMENDED', 'ACTIVE', 'SUSPENDED', 'EXPIRED', 'INACTIVE', 'REJECTED']);
export const membershipTypeEnum = mysqlEnum('membershipType', ['REGULAR', 'ASSOCIATE', 'HONORARY', 'LIFETIME']);
export const genderEnum = mysqlEnum('gender', ['MALE', 'FEMALE']);
export const officialLevelEnum = mysqlEnum('positionLevel', ['NATIONAL', 'STATE', 'LOCAL_GOVERNMENT', 'BRANCH']);
export const jurisdictionLevelEnum = mysqlEnum('jurisdictionLevel', ['SYSTEM', 'NATIONAL', 'STATE', 'LOCAL_GOVERNMENT', 'BRANCH']);
export const paymentStatusEnum = mysqlEnum('paymentStatus', ['PENDING', 'SUCCESS', 'FAILED', 'CANCELLED', 'REFUNDED']);
export const paymentTypeEnum = mysqlEnum('paymentType', ['MEMBERSHIP_FEE', 'RENEWAL', 'DONATION', 'EVENT_FEE', 'BURIAL_FEE', 'LEVY', 'CONTEST_FEE', 'OTHER']);
export const feeTargetEnum = mysqlEnum('targetType', ['ALL_MEMBERS', 'OFFICIALS']);

// Burial Enums
export const burialRequestStatusEnum = mysqlEnum('status', ['PENDING', 'APPROVED_UNPAID', 'PAID', 'BURIAL_DONE', 'REJECTED']);
export const sexEnum = mysqlEnum('sex', ['MALE', 'FEMALE']);
export const maritalStatusEnum = mysqlEnum('maritalStatus', ['SINGLE', 'MARRIED', 'DIVORCED', 'WIDOWED']);
export const educationalAttainmentEnum = mysqlEnum('educationalAttainment', ['NONE', 'PRIMARY', 'SECONDARY', 'TERTIARY', 'OTHER']);
export const documentTypeEnum = mysqlEnum('documentType', ['ID_CARD', 'CERTIFICATE', 'PHOTO', 'CONTRACT', 'REPORT', 'MINUTES', 'OTHER']);
export const emailStatusEnum = mysqlEnum('status', ['PENDING', 'SENT', 'FAILED', 'BOUNCED']);
export const notificationTypeEnum = mysqlEnum('type', ['INFO', 'SUCCESS', 'WARNING', 'ERROR']);
export const postTypeEnum = mysqlEnum('postType', ['NEWS', 'EVENT', 'ANNOUNCEMENT']);
export const occasionRequestStatusEnum = mysqlEnum('status', ['PENDING', 'APPROVED', 'COMPLETED', 'REJECTED']); // Object name unique, internal name restored
export const occasionRoleEnum = mysqlEnum('role', ['COORDINATING', 'WITNESS']); // Object name unique, internal name restored

// Finance Enums
export const budgetStatusEnum = mysqlEnum('status', ['DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED']);
export const requestStatusEnum = mysqlEnum('status', ['PENDING', 'RECOMMENDED', 'APPROVED', 'DISBURSED', 'REJECTED']);
export const transactionTypeEnum = mysqlEnum('type', ['INFLOW', 'OUTFLOW']);

// Programme Enums
export const programmeStatusEnum = mysqlEnum('status', ['DRAFT', 'PENDING_STATE', 'PENDING_NATIONAL', 'APPROVED', 'REJECTED', 'CANCELLED', 'COMPLETED', 'POSTPONED']);
export const targetAudienceEnum = mysqlEnum('targetAudience', ['PUBLIC', 'MEMBERS', 'BROTHERS', 'SISTERS', 'CHILDREN', 'YOUTH', 'ELDERS']);
export const registrationStatusEnum = mysqlEnum('status', ['REGISTERED', 'PENDING_PAYMENT', 'PARTIALLY_PAID', 'PAID', 'ATTENDED', 'CANCELLED']);
export const programmeFormatEnum = mysqlEnum('format', ['PHYSICAL', 'VIRTUAL', 'HYBRID']);
export const programmeFrequencyEnum = mysqlEnum('frequency', ['WEEKLY', 'MONTHLY', 'QUARTERLY', 'BI-ANNUALLY', 'ANNUALLY', 'ONCE', 'CUSTOM']);
export const recurrenceTypeEnum = mysqlEnum('recurrence_type', ['BY_DATE','BY_DAY_OF_WEEK']);

// Asset Enums
export const assetCategoryEnum = mysqlEnum('category', ['FURNITURE', 'ELECTRONICS', 'VEHICLE', 'PROPERTY', 'EQUIPMENT', 'OTHER']);
export const assetConditionEnum = mysqlEnum('condition', ['NEW', 'GOOD', 'FAIR', 'POOR', 'DAMAGED', 'LOST']);
export const assetStatusEnum = mysqlEnum('status', ['ACTIVE', 'IN_MAINTENANCE', 'DISPOSED', 'STOLEN', 'ARCHIVED']);
export const specialProgrammeCategoryEnum = mysqlEnum('category', ['TESKIYAH_WORKSHOP', 'FRIDAY_KHUTHBAH', 'PRESS_RELEASE', 'STATE_OF_THE_NATION', 'OTHER']);
export const specialProgrammeFileTypeEnum = mysqlEnum('specialProgrammeFileType', ['AUDIO', 'VIDEO', 'DOCUMENT', 'OTHER']);
export const maintenanceTypeEnum = mysqlEnum('type', ['REPAIR', 'SERVICE', 'INSPECTION', 'UPGRADE']);
// Unique asset enum names to avoid column name conflicts in Drizzle
export const assetCategoryColEnum = mysqlEnum('assetCategory', ['FURNITURE', 'ELECTRONICS', 'VEHICLE', 'PROPERTY', 'EQUIPMENT', 'OTHER']);
export const assetConditionColEnum = mysqlEnum('assetCondition', ['NEW', 'GOOD', 'FAIR', 'POOR', 'DAMAGED', 'LOST']);
export const assetStatusColEnum = mysqlEnum('assetStatus', ['ACTIVE', 'IN_MAINTENANCE', 'DISPOSED', 'STOLEN', 'ARCHIVED']);
export const maintenanceTypeColEnum = mysqlEnum('maintenanceTypeCol', ['REPAIR', 'SERVICE', 'INSPECTION', 'UPGRADE']);
export const campaignStatusEnum = mysqlEnum('status', ['PENDING', 'ACTIVE', 'PAUSED', 'COMPLETED', 'ARCHIVED']);
export const reportTypeEnum = mysqlEnum('type', ['MONTHLY_ACTIVITY', 'QUARTERLY_STATE', 'ANNUAL_CONGRESS', 'FINANCIAL']);
export const reportStatusEnum = mysqlEnum('status', ['DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED']);
export const settingsCategoryEnum = mysqlEnum('category', ['EMAIL', 'NOTIFICATION', 'GENERAL', 'AI', 'INTEGRATION']);
export const messageTypeEnum = mysqlEnum('type', ['TEXT', 'IMAGE', 'E2AE']); // Added E2AE for encrypted

// Meeting / Broadcast Enums
export const meetingStatusEnum = mysqlEnum('meetingStatus', ['SCHEDULED', 'ONGOING', 'ENDED', 'CANCELLED']);
export const meetingAttendanceStatusEnum = mysqlEnum('meetingAttendanceStatus', ['INVITED', 'PRESENT', 'ABSENT', 'EXCUSED']);
export const meetingDocTypeEnum = mysqlEnum('meetingDocType', ['AGENDA', 'MINUTES', 'MEMBER_REPORT', 'OTHER']);
export const meetingDocSubmissionStatusEnum = mysqlEnum('meetingDocSubmissionStatus', ['ON_TIME', 'LATE']);
export const certTemplateTypeEnum = mysqlEnum('certTemplateType', ['TMC_ONLY', 'PARTNER_ONLY', 'BOTH']);
export const meetingTargetAudienceEnum = mysqlEnum('meetingTargetAudience', ['OFFICIALS_ONLY', 'ALL_MEMBERS_JURISDICTION', 'ALL_MEMBERS_GLOBAL']);

// Users
export const users = mysqlTable("users", {
    id: varchar("id", { length: 255 })
        .primaryKey()
        .$defaultFn(() => crypto.randomUUID()),
    name: varchar("name", { length: 255 }),
    email: varchar("email", { length: 255 }).notNull(),
    emailVerified: timestamp("emailVerified", { mode: "date", fsp: 3 }),
    image: varchar("image", { length: 255 }),
    password: varchar("password", { length: 255 }),
    phone: varchar("phone", { length: 255 }),
    country: varchar("country", { length: 255 }),
    address: varchar("address", { length: 255 }),
    // E2EE Fields
    publicKey: text("publicKey"),
    encryptedPrivateKey: text("encryptedPrivateKey"),
    salt: varchar("salt", { length: 255 }),
    encryptedPrivateKeyRecovery: text("encryptedPrivateKeyRecovery"),
    recoveryKeyHash: varchar("recoveryKeyHash", { length: 255 }),

    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: timestamp("updatedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`).$defaultFn(() => new Date()).$onUpdateFn(() => new Date()),
});

// NextAuth Accounts
export const accounts = mysqlTable("accounts", {
    userId: varchar("userId", { length: 255 })
        .notNull()
        .references(() => users.id, { onDelete: "cascade" }),
    type: varchar("type", { length: 255 }).$type<AdapterAccountType>().notNull(),
    provider: varchar("provider", { length: 255 }).notNull(),
    providerAccountId: varchar("providerAccountId", { length: 255 }).notNull(),
    refresh_token: text("refresh_token"),
    access_token: text("access_token"),
    expires_at: int("expires_at"),
    token_type: varchar("token_type", { length: 255 }),
    scope: varchar("scope", { length: 255 }),
    id_token: text("id_token"),
    session_state: varchar("session_state", { length: 255 }),
}, (account) => ({
    compoundKey: primaryKey({
        columns: [account.provider, account.providerAccountId],
    }),
}));

// NextAuth Sessions
export const sessions = mysqlTable("sessions", {
    sessionToken: varchar("sessionToken", { length: 255 }).primaryKey(),
    userId: varchar("userId", { length: 255 })
        .notNull()
        .references(() => users.id, { onDelete: "cascade" }),
    expires: timestamp("expires", { mode: "date", fsp: 3 }).notNull(),
});

// NextAuth Verification Tokens
export const verificationTokens = mysqlTable("verification_tokens", {
    identifier: varchar("identifier", { length: 255 }).notNull(),
    token: varchar("token", { length: 255 }).notNull(),
    expires: timestamp("expires", { mode: "date", fsp: 3 }).notNull(),
}, (vt) => ({
    compoundKey: primaryKey({
        columns: [vt.identifier, vt.token],
    }),
}));

// Organizations
export const organizations = mysqlTable("organizations", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    name: varchar("name", { length: 255 }).notNull(),
    level: orgLevelEnum.notNull(),
    code: varchar("code", { length: 255 }).notNull().unique(), // Should be unique
    parentId: varchar("parentId", { length: 255 }), // Self relation needs explicit handling in query usually, references organizations.id
    description: text("description"),
    address: varchar("address", { length: 255 }),
    city: varchar("city", { length: 255 }),
    state: varchar("state", { length: 255 }),
    country: varchar("country", { length: 255 }).default("Nigeria"),
    phone: varchar("phone", { length: 255 }),
    email: varchar("email", { length: 255 }),
    // Planning Settings
    planningDeadlineMonth: int("planningDeadlineMonth").default(12), // 1-12
    planningDeadlineDay: int("planningDeadlineDay").default(12), // 1-31
    website: varchar("website", { length: 255 }),
    // CMS Fields
    welcomeMessage: text("welcomeMessage"),
    welcomeImageUrl: varchar("welcomeImageUrl", { length: 500 }),
    googleMapUrl: text("googleMapUrl"), // Can be long for iframes
    socialLinks: json("socialLinks"), // { facebook: string, twitter: string, etc. }

    // CMS Fields
    missionText: text("missionText"),
    visionText: text("visionText"),
    whatsapp: varchar("whatsapp", { length: 255 }),
    officeHours: varchar("officeHours", { length: 255 }),
    sliderImages: json("sliderImages"),

    // Paystack Subaccount Integration
    paystackSubaccountCode: varchar("paystackSubaccountCode", { length: 255 }),
    bankName: varchar("bankName", { length: 255 }),
    accountNumber: varchar("accountNumber", { length: 255 }),
    bankCode: varchar("bankCode", { length: 255 }),

    isActive: boolean("isActive").default(true),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: timestamp("updatedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`).$defaultFn(() => new Date()).$onUpdateFn(() => new Date()),
});

// Galleries
export const galleries = mysqlTable("galleries", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    organizationId: varchar("organizationId", { length: 255 }).notNull().references(() => organizations.id, { onDelete: "cascade" }),
    title: varchar("title", { length: 255 }).notNull(),
    description: text("description"),
    isActive: boolean("isActive").default(true),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: timestamp("updatedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`).$defaultFn(() => new Date()).$onUpdateFn(() => new Date()),
});

// Gallery Images
export const galleryImages = mysqlTable("gallery_images", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    galleryId: varchar("galleryId", { length: 255 }).notNull().references(() => galleries.id, { onDelete: "cascade" }),
    imageUrl: varchar("imageUrl", { length: 500 }).notNull(),
    caption: varchar("caption", { length: 255 }),
    order: int("order").default(0),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
});

// Posts
export const posts = mysqlTable("posts", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    organizationId: varchar("organizationId", { length: 255 }).notNull().references(() => organizations.id, { onDelete: "cascade" }),
    authorId: varchar("authorId", { length: 255 }).notNull().references(() => users.id),
    title: varchar("title", { length: 255 }).notNull(),
    slug: varchar("slug", { length: 255 }).unique().notNull(),
    excerpt: text("excerpt"),
    content: text("content").notNull(),
    coverImage: varchar("coverImage", { length: 500 }),
    postType: postTypeEnum.default('NEWS'),
    isPublished: boolean("isPublished").default(false),
    publishedAt: timestamp("publishedAt", { mode: "date", fsp: 3 }),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: timestamp("updatedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`).$defaultFn(() => new Date()).$onUpdateFn(() => new Date()),

});

// ID Generation Tables
export const jurisdictionCodes = mysqlTable("jurisdiction_codes", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    type: mysqlEnum('type', ['COUNTRY', 'STATE']).notNull(),
    name: varchar("name", { length: 255 }).notNull(), // Nigeria, Lagos
    code: varchar("code", { length: 255 }).notNull(), // 01, 01
    parentId: varchar("parentId", { length: 255 }), // Link State to Country (optional for Country)
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: timestamp("updatedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`).$defaultFn(() => new Date()).$onUpdateFn(() => new Date()),
});

export const memberIdSequences = mysqlTable("member_id_sequences", {
    key: varchar("key", { length: 255 }).primaryKey(), // e.g. "01-01" (CountryCode-StateCode)
    lastSerial: int("lastSerial").notNull().default(0),
    updatedAt: timestamp("updatedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`).$defaultFn(() => new Date()).$onUpdateFn(() => new Date()),
});

// Members
export const members = mysqlTable("members", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    userId: varchar("userId", { length: 255 }).notNull().unique().references(() => users.id, { onDelete: "cascade" }),
    organizationId: varchar("organizationId", { length: 255 }).notNull().references(() => organizations.id),
    memberId: varchar("memberId", { length: 255 }).unique(),
    status: memberStatusEnum.default('PENDING'),
    membershipType: membershipTypeEnum.default('REGULAR'),
    dateJoined: timestamp("dateJoined", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    dateExpired: timestamp("dateExpired", { mode: "date", fsp: 3 }),
    isActive: boolean("isActive").default(true),
    dateOfBirth: timestamp("dateOfBirth", { mode: "date", fsp: 3 }),
    gender: genderEnum,
    occupation: varchar("occupation", { length: 255 }),
    address: varchar("address", { length: 255 }),
    emergencyContact: varchar("emergencyContact", { length: 255 }),
    emergencyPhone: varchar("emergencyPhone", { length: 255 }),
    metadata: json("metadata"),
    recommendedBy: varchar("recommendedBy", { length: 255 }).references(() => users.id, { onDelete: "set null" }),
    recommendedAt: timestamp("recommendedAt", { mode: "date", fsp: 3 }),
    approvedBy: varchar("approvedBy", { length: 255 }).references(() => users.id, { onDelete: "set null" }),
    approvedAt: timestamp("approvedAt", { mode: "date", fsp: 3 }),
    rejectionReason: text("rejectionReason"),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: timestamp("updatedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`).$defaultFn(() => new Date()).$onUpdateFn(() => new Date()),
});

// Officials
export const officials = mysqlTable("officials", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    userId: varchar("userId", { length: 255 }).notNull().unique().references(() => users.id, { onDelete: "cascade" }),
    organizationId: varchar("organizationId", { length: 255 }).notNull().references(() => organizations.id),
    officeId: varchar("officeId", { length: 255 }).references(() => offices.id),
    position: varchar("position", { length: 255 }).notNull(),
    positionLevel: officialLevelEnum.notNull(),
    dateElected: timestamp("dateElected", { mode: "date", fsp: 3 }),
    dateAppointed: timestamp("dateAppointed", { mode: "date", fsp: 3 }),
    termStart: timestamp("termStart", { mode: "date", fsp: 3 }).notNull(),
    termEnd: timestamp("termEnd", { mode: "date", fsp: 3 }),
    image: varchar("image", { length: 500 }),
    bio: text("bio"),
    isActive: boolean("isActive").default(true),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: timestamp("updatedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`).$defaultFn(() => new Date()).$onUpdateFn(() => new Date()),
});

// Offices
export const offices = mysqlTable("offices", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    organizationId: varchar("organizationId", { length: 255 }).notNull().references(() => organizations.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 255 }).notNull(), // e.g. "Dawah", "Education", "Secretary"
    description: text("description"),
    managedSpecialCategories: json("managedSpecialCategories").$type<string[]>(),
    isActive: boolean("isActive").default(true),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: timestamp("updatedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`).$defaultFn(() => new Date()).$onUpdateFn(() => new Date()),
});

// Roles
export const roles = mysqlTable("roles", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    name: varchar("name", { length: 255 }).unique().notNull(),
    code: varchar("code", { length: 255 }).unique().notNull(),
    description: text("description"),
    jurisdictionLevel: jurisdictionLevelEnum.notNull(),
    isSystem: boolean("isSystem").default(false),
    isActive: boolean("isActive").default(true),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: timestamp("updatedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`).$defaultFn(() => new Date()).$onUpdateFn(() => new Date()),
});

// Permissions
export const permissions = mysqlTable("permissions", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    code: varchar("code", { length: 255 }).unique().notNull(),
    name: varchar("name", { length: 255 }).notNull(),
    description: text("description"),
    category: varchar("category", { length: 255 }).notNull(),
    isActive: boolean("isActive").default(true),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: timestamp("updatedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`).$defaultFn(() => new Date()).$onUpdateFn(() => new Date()),
});

// User Roles Junction
export const userRoles = mysqlTable("user_roles", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    userId: varchar("userId", { length: 255 }).notNull().references(() => users.id, { onDelete: "cascade" }),
    roleId: varchar("roleId", { length: 255 }).notNull().references(() => roles.id, { onDelete: "cascade" }),
    organizationId: varchar("organizationId", { length: 255 }).references(() => organizations.id, { onDelete: "cascade" }),
    assignedBy: varchar("assignedBy", { length: 255 }),
    assignedAt: timestamp("assignedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    expiresAt: timestamp("expiresAt", { mode: "date", fsp: 3 }),
    isActive: boolean("isActive").default(true),
    metadata: json("metadata"),
}); // Index handling is implicit or can be added via 3rd arg

// Role Permissions Junction
export const rolePermissions = mysqlTable("role_permissions", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    roleId: varchar("roleId", { length: 255 }).notNull().references(() => roles.id, { onDelete: "cascade" }),
    permissionId: varchar("permissionId", { length: 255 }).notNull().references(() => permissions.id, { onDelete: "cascade" }),
    granted: boolean("granted").default(true),
    grantedAt: timestamp("grantedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    grantedBy: varchar("grantedBy", { length: 255 }),
});

// Payments
export const payments = mysqlTable("payments", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    userId: varchar("userId", { length: 255 }).references(() => users.id, { onDelete: "set null" }),
    organizationId: varchar("organizationId", { length: 255 }).references(() => organizations.id, { onDelete: "set null" }),
    memberId: varchar("memberId", { length: 255 }).references(() => members.id, { onDelete: "set null" }),
    amount: decimal("amount", { precision: 10, scale: 2 }).notNull(),
    currency: varchar("currency", { length: 255 }).default("NGN"),
    status: paymentStatusEnum.default('PENDING'),
    paymentType: paymentTypeEnum.notNull(),
    paystackRef: varchar("paystackRef", { length: 255 }).unique(),
    paystackResponse: json("paystackResponse"),
    description: varchar("description", { length: 255 }),
    metadata: json("metadata"),
    paidAt: timestamp("paidAt", { mode: "date", fsp: 3 }),
    campaignId: varchar("campaignId", { length: 255 }).references(() => fundraisingCampaigns.id, { onDelete: "set null" }),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: timestamp("updatedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`).$defaultFn(() => new Date()).$onUpdateFn(() => new Date()),
});

// Fundraising Campaigns
export const fundraisingCampaigns = mysqlTable("fundraising_campaigns", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    organizationId: varchar("organizationId", { length: 255 }).notNull().references(() => organizations.id, { onDelete: "cascade" }),
    title: varchar("title", { length: 255 }).notNull(),
    slug: varchar("slug", { length: 255 }).notNull(),
    description: text("description"),
    targetAmount: decimal("targetAmount", { precision: 15, scale: 2 }).default("0.00"),
    raisedAmount: decimal("raisedAmount", { precision: 15, scale: 2 }).default("0.00"),
    startDate: timestamp("startDate", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    endDate: timestamp("endDate", { mode: "date", fsp: 3 }),
    status: campaignStatusEnum.default('ACTIVE'),
    coverImage: varchar("coverImage", { length: 500 }),
    allowCustomAmount: boolean("allowCustomAmount").default(true),
    suggestedAmounts: json("suggestedAmounts"),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: timestamp("updatedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`).$defaultFn(() => new Date()).$onUpdateFn(() => new Date()),
}, (t) => ({
    orgSlugIdx: uniqueIndex("campaign_org_slug_idx").on(t.organizationId, t.slug),
}));

// Documents
export const documents = mysqlTable("documents", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    userId: varchar("userId", { length: 255 }).references(() => users.id, { onDelete: "set null" }),
    organizationId: varchar("organizationId", { length: 255 }).references(() => organizations.id, { onDelete: "set null" }),
    memberId: varchar("memberId", { length: 255 }).references(() => members.id, { onDelete: "set null" }),
    fileName: varchar("fileName", { length: 255 }).notNull(),
    fileType: varchar("fileType", { length: 255 }).notNull(),
    fileSize: int("fileSize").notNull(),
    fileUrl: varchar("fileUrl", { length: 500 }).notNull(),
    documentType: documentTypeEnum.notNull(),
    description: varchar("description", { length: 255 }),
    isPublic: boolean("isPublic").default(false),
    metadata: json("metadata"),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: timestamp("updatedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`).$defaultFn(() => new Date()).$onUpdateFn(() => new Date()),
});

// Audit Logs
export const auditLogs = mysqlTable("audit_logs", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    userId: varchar("userId", { length: 255 }).references(() => users.id, { onDelete: "set null" }),
    action: varchar("action", { length: 255 }).notNull(),
    entityType: varchar("entityType", { length: 255 }).notNull(),
    entityId: varchar("entityId", { length: 255 }),
    organizationId: varchar("organizationId", { length: 255 }),
    description: varchar("description", { length: 500 }),
    ipAddress: varchar("ipAddress", { length: 255 }),
    userAgent: varchar("userAgent", { length: 255 }),
    metadata: json("metadata"),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
});

// Site Visitor Tracking
export const siteVisits = mysqlTable("site_visits", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    visitorId: varchar("visitorId", { length: 255 }).notNull(),
    sessionId: varchar("sessionId", { length: 255 }).notNull(),
    path: varchar("path", { length: 500 }).notNull(),
    userId: varchar("userId", { length: 255 }).references(() => users.id, { onDelete: "set null" }),
    userAgent: text("userAgent"),
    ip: varchar("ip", { length: 255 }),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
});

// Email Logs
export const emailLogs = mysqlTable("email_logs", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    to: varchar("to", { length: 255 }).notNull(),
    from: varchar("from", { length: 255 }).notNull(),
    subject: varchar("subject", { length: 255 }).notNull(),
    template: varchar("template", { length: 255 }),
    status: emailStatusEnum.default('PENDING'),
    provider: varchar("provider", { length: 255 }),
    providerId: varchar("providerId", { length: 255 }),
    error: text("error"),
    metadata: json("metadata"),
    sentAt: timestamp("sentAt", { mode: "date", fsp: 3 }),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
});

// System Settings
export const systemSettings = mysqlTable("system_settings", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    settingKey: varchar("settingKey", { length: 100 }).notNull().unique(),
    settingValue: text("settingValue"),
    category: settingsCategoryEnum.notNull(),
    isEncrypted: boolean("isEncrypted").default(false),
    description: varchar("description", { length: 500 }),
    updatedBy: varchar("updatedBy", { length: 255 }),
    updatedAt: timestamp("updatedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`).$defaultFn(() => new Date()).$onUpdateFn(() => new Date()),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
});

// Email Templates
export const emailTemplates = mysqlTable("email_templates", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    templateKey: varchar("templateKey", { length: 100 }).notNull().unique(),
    name: varchar("name", { length: 255 }).notNull(),
    subject: varchar("subject", { length: 255 }).notNull(),
    htmlBody: text("htmlBody").notNull(),
    textBody: text("textBody"),
    variables: json("variables"),
    description: varchar("description", { length: 500 }),
    isActive: boolean("isActive").default(true),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: timestamp("updatedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`).$defaultFn(() => new Date()).$onUpdateFn(() => new Date()),
});

// Notifications
export const notifications = mysqlTable("notifications", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    userId: varchar("userId", { length: 255 }).notNull().references(() => users.id, { onDelete: "cascade" }),
    title: varchar("title", { length: 255 }).notNull(),
    message: text("message").notNull(),
    type: notificationTypeEnum.default('INFO'),
    isRead: boolean("isRead").default(false),
    actionUrl: varchar("actionUrl", { length: 500 }),
    metadata: json("metadata"),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: timestamp("updatedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`).$defaultFn(() => new Date()).$onUpdateFn(() => new Date()),
});

// Chat System Tables
export const chats = mysqlTable("chats", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    name: varchar("name", { length: 255 }),
    isGroup: boolean("isGroup").default(false),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: timestamp("updatedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`).$defaultFn(() => new Date()).$onUpdateFn(() => new Date()),
});

export const chatParticipants = mysqlTable("chat_participants", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    chatId: varchar("chatId", { length: 255 }).notNull().references(() => chats.id, { onDelete: "cascade" }),
    userId: varchar("userId", { length: 255 }).notNull().references(() => users.id, { onDelete: "cascade" }),
    isAdmin: boolean("isAdmin").default(false),
    joinedAt: timestamp("joinedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
}, (t) => ({
    uniqueParticipant: uniqueIndex("chat_participants_unique_idx").on(t.chatId, t.userId),
}));

export const messages = mysqlTable("messages", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    chatId: varchar("chatId", { length: 255 }).notNull().references(() => chats.id, { onDelete: "cascade" }),
    senderId: varchar("senderId", { length: 255 }).notNull().references(() => users.id),
    content: text("content"),
    mediaUrl: varchar("mediaUrl", { length: 500 }),
    readBy: json("readBy"),
    // E2EE
    type: messageTypeEnum.default('TEXT'),
    encryptedKeys: json("encryptedKeys"), // { userId: encryptedSymmetricKey }

    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
});

// Broadcast Messages
export const targetTypeEnum = mysqlEnum('target_type', ['ALL', 'OFFICIALS_ONLY', 'INDIVIDUALS', 'JURISDICTION_MEMBERS']);
// Broadcasts need TWO distinct level columns (they previously shared `level` → insert collision)
export const broadcastTargetLevelEnum = mysqlEnum('target_level', ['NATIONAL', 'STATE', 'LOCAL_GOVERNMENT', 'BRANCH']);
export const broadcastTargetOfficialLevelEnum = mysqlEnum('target_official_level', ['NATIONAL', 'STATE', 'LOCAL_GOVERNMENT', 'BRANCH']);

export const broadcasts = mysqlTable("broadcasts", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    senderId: varchar("senderId", { length: 255 }).notNull().references(() => users.id, { onDelete: "cascade" }),
    title: varchar("title", { length: 255 }).notNull(),
    content: text("content").notNull(),
    media: json("media"), // Array of { type: 'image' | 'audio' | 'video', url: string }
    targetType: targetTypeEnum.default('JURISDICTION_MEMBERS'),
    targetLevel: broadcastTargetLevelEnum, // Optional if targetType is INDIVIDUALS
    targetOfficialLevel: broadcastTargetOfficialLevelEnum, // For OFFICIALS_ONLY
    targetId: varchar("targetId", { length: 255 }), // Organization ID
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: timestamp("updatedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`).$defaultFn(() => new Date()).$onUpdateFn(() => new Date()),
});

export const broadcastRecipients = mysqlTable("broadcast_recipients", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    broadcastId: varchar("broadcastId", { length: 255 }).notNull().references(() => broadcasts.id, { onDelete: "cascade" }),
    userId: varchar("userId", { length: 255 }).notNull().references(() => users.id, { onDelete: "cascade" }),
    status: mysqlEnum('status', ['DELIVERED', 'READ']).default('DELIVERED'),
    deliveredAt: timestamp("deliveredAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    readAt: timestamp("readAt", { mode: "date", fsp: 3 }),
});

// Broadcast Relations
export const broadcastsRelations = relations(broadcasts, ({ one, many }) => ({
    sender: one(users, {
        fields: [broadcasts.senderId],
        references: [users.id],
    }),
    targetOrganization: one(organizations, {
        fields: [broadcasts.targetId],
        references: [organizations.id],
    }),
    recipients: many(broadcastRecipients),
}));

export const broadcastRecipientsRelations = relations(broadcastRecipients, ({ one }) => ({
    broadcast: one(broadcasts, {
        fields: [broadcastRecipients.broadcastId],
        references: [broadcasts.id],
    }),
    user: one(users, {
        fields: [broadcastRecipients.userId],
        references: [users.id],
    }),
}));





// Chat Relations
export const chatsRelations = relations(chats, ({ many }) => ({
    participants: many(chatParticipants),
    messages: many(messages),
}));

export const backups = mysqlTable("backups", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    name: varchar("name", { length: 255 }).notNull(),
    type: mysqlEnum('type', ['MANUAL', 'AUTOMATED']).default('MANUAL'),
    databaseUrl: varchar("databaseUrl", { length: 500 }), // S3 URL
    filesUrl: varchar("filesUrl", { length: 500 }), // S3 URL
    size: bigint("size", { mode: "number" }), // Total size in bytes
    status: mysqlEnum('backupStatus', ['PENDING', 'COMPLETED', 'FAILED']).default('PENDING'),
    error: text("error"),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    createdBy: varchar("createdBy", { length: 255 }).references(() => users.id),
});

export const chatParticipantsRelations = relations(chatParticipants, ({ one }) => ({
    chat: one(chats, {
        fields: [chatParticipants.chatId],
        references: [chats.id],
    }),
    user: one(users, {
        fields: [chatParticipants.userId],
        references: [users.id],
    }),
}));

export const backupsRelations = relations(backups, ({ one }) => ({
    creator: one(users, {
        fields: [backups.createdBy],
        references: [users.id],
    }),
}));

export const messagesRelations = relations(messages, ({ one }) => ({
    chat: one(chats, {
        fields: [messages.chatId],
        references: [chats.id],
    }),
    sender: one(users, {
        fields: [messages.senderId],
        references: [users.id],
    }),
}));

// Relations
export const usersRelations = relations(users, ({ one, many }) => ({
    accounts: many(accounts),
    sessions: many(sessions),
    memberProfile: one(members, {
        fields: [users.id],
        references: [members.userId],
    }),
    officialProfile: one(officials, {
        fields: [users.id],
        references: [officials.userId],
    }),
    userRoles: many(userRoles),
    auditLogs: many(auditLogs),
    documents: many(documents),
    payments: many(payments),
    notifications: many(notifications),
    posts: many(posts),
    chats: many(chatParticipants),
    messagesSent: many(messages),
    assets: many(assets),
    burialRequests: many(burialRequests),
    competitionSubmissions: many(competitionSubmissions),
}));

export const organizationsRelations = relations(organizations, ({ one, many }) => ({
    parent: one(organizations, {
        fields: [organizations.parentId],
        references: [organizations.id],
        relationName: "OrgHierarchy",
    }),
    children: many(organizations, {
        relationName: "OrgHierarchy",
    }),
    members: many(members),
    officials: many(officials),
    userRoles: many(userRoles),
    documents: many(documents),
    payments: many(payments),
    galleries: many(galleries),
    posts: many(posts),
    chats: many(chatParticipants),
    messagesSent: many(messages),
    assets: many(assets),
    budgets: many(financeBudgets),
    fundRequests: many(financeFundRequests),
    transactions: many(financeTransactions),
    pages: many(pages),
    navigationItems: many(navigationItems),
    campaigns: many(fundraisingCampaigns),
    competitions: many(competitions),
}));

export const galleriesRelations = relations(galleries, ({ one, many }) => ({
    organization: one(organizations, {
        fields: [galleries.organizationId],
        references: [organizations.id],
    }),
    images: many(galleryImages),
}));

export const galleryImagesRelations = relations(galleryImages, ({ one }) => ({
    gallery: one(galleries, {
        fields: [galleryImages.galleryId],
        references: [galleries.id],
    }),
}));

export const membersRelations = relations(members, ({ one, many }) => ({
    user: one(users, {
        fields: [members.userId],
        references: [users.id],
    }),
    organization: one(organizations, {
        fields: [members.organizationId],
        references: [organizations.id],
    }),
    recommender: one(users, {
        fields: [members.recommendedBy],
        references: [users.id],
    }),
    approver: one(users, {
        fields: [members.approvedBy],
        references: [users.id],
    }),
    payments: many(payments),
    documents: many(documents),
}));

export const officialsRelations = relations(officials, ({ one }) => ({
    user: one(users, {
        fields: [officials.userId],
        references: [users.id],
    }),
    organization: one(organizations, {
        fields: [officials.organizationId],
        references: [organizations.id],
    }),
}));

export const rolesRelations = relations(roles, ({ many }) => ({
    userRoles: many(userRoles),
    rolePermissions: many(rolePermissions),
}));

export const permissionsRelations = relations(permissions, ({ many }) => ({
    rolePermissions: many(rolePermissions),
}));

export const userRolesRelations = relations(userRoles, ({ one }) => ({
    user: one(users, {
        fields: [userRoles.userId],
        references: [users.id],
    }),
    role: one(roles, {
        fields: [userRoles.roleId],
        references: [roles.id],
    }),
    organization: one(organizations, {
        fields: [userRoles.organizationId],
        references: [organizations.id],
    }),
}));

export const rolePermissionsRelations = relations(rolePermissions, ({ one }) => ({
    role: one(roles, {
        fields: [rolePermissions.roleId],
        references: [roles.id],
    }),
    permission: one(permissions, {
        fields: [rolePermissions.permissionId],
        references: [permissions.id],
    }),
}));

export const paymentsRelations = relations(payments, ({ one }) => ({
    member: one(members, {
        fields: [payments.memberId],
        references: [members.id],
    }),
    user: one(users, {
        fields: [payments.userId],
        references: [users.id],
    }),
    organization: one(organizations, {
        fields: [payments.organizationId],
        references: [organizations.id],
    }),
    burialRequest: one(burialRequests, {
        fields: [payments.id],
        references: [burialRequests.paymentId],
    }),
    campaign: one(fundraisingCampaigns, {
        fields: [payments.campaignId],
        references: [fundraisingCampaigns.id],
    }),
}));

export const fundraisingCampaignsRelations = relations(fundraisingCampaigns, ({ one, many }) => ({
    organization: one(organizations, {
        fields: [fundraisingCampaigns.organizationId],
        references: [organizations.id],
    }),
    donations: many(payments),
}));

export const notificationsRelations = relations(notifications, ({ one }) => ({
    user: one(users, {
        fields: [notifications.userId],
        references: [users.id],
    }),
}));

export const postsRelations = relations(posts, ({ one }) => ({
    organization: one(organizations, {
        fields: [posts.organizationId],
        references: [organizations.id],
    }),
    author: one(users, {
        fields: [posts.authorId],
        references: [users.id],
    }),
}));

export const siteVisitsRelations = relations(siteVisits, ({ one }) => ({
    user: one(users, {
        fields: [siteVisits.userId],
        references: [users.id],
    }),
}));

export const auditLogsRelations = relations(auditLogs, ({ one }) => ({
    user: one(users, {
        fields: [auditLogs.userId],
        references: [users.id],
    }),
    organization: one(organizations, {
        fields: [auditLogs.organizationId],
        references: [organizations.id],
    }),
}));

// Adhkar Centres
export const adhkarCentres = mysqlTable("adhkar_centres", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    name: varchar("name", { length: 255 }).notNull(),
    venue: varchar("venue", { length: 255 }).notNull(),
    address: text("address").notNull(),
    time: varchar("time", { length: 255 }).notNull(), // e.g. "Sundays 4pm"
    contactNumber: varchar("contactNumber", { length: 255 }),
    state: varchar("state", { length: 255 }).notNull(),
    lga: varchar("lga", { length: 255 }).notNull(),
    organizationId: varchar("organizationId", { length: 255 }), // Optional link to specific org unit
    isActive: boolean("isActive").default(true),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: timestamp("updatedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`).$defaultFn(() => new Date()).$onUpdateFn(() => new Date()),
});

export const teskiyahCentres = mysqlTable("teskiyah_centres", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    name: varchar("name", { length: 255 }).notNull(),
    venue: varchar("venue", { length: 255 }).notNull(),
    address: text("address").notNull(),
    time: varchar("time", { length: 255 }).notNull(), // Corresponds to dateTime in user snippet
    contactNumber: varchar("contactNumber", { length: 255 }),
    state: varchar("state", { length: 255 }).notNull(),
    lga: varchar("lga", { length: 255 }).notNull(),
    branch: varchar("branch", { length: 255 }), // Specific to Teskiyah
    organizationId: varchar("organizationId", { length: 255 }),
    isActive: boolean("isActive").default(true),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: timestamp("updatedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`).$defaultFn(() => new Date()).$onUpdateFn(() => new Date()),
});

// Navigation Items
export const navigationItems = mysqlTable("navigation_items", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    organizationId: varchar("organizationId", { length: 255 }).references(() => organizations.id, { onDelete: "cascade" }),
    label: varchar("label", { length: 255 }).notNull(),
    path: varchar("path", { length: 255 }), // Nullable for dropdown parents
    parentId: varchar("parentId", { length: 255 }), // Self-reference manually handled
    order: int("order").notNull().default(0),
    type: mysqlEnum('type', ['link', 'dropdown', 'button']).default('link'),
    isActive: boolean("isActive").default(true),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: timestamp("updatedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`).$defaultFn(() => new Date()).$onUpdateFn(() => new Date()),
});



// Occasions (Engagement Module)
export const occasionTypes = mysqlTable("occasion_types", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    name: varchar("name", { length: 255 }).notNull().unique(), // Nikkah, Naming, etc.
    certificateFee: decimal("certificateFee", { precision: 10, scale: 2 }).default("0.00"),
    isActive: boolean("isActive").default(true),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: timestamp("updatedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`).$defaultFn(() => new Date()).$onUpdateFn(() => new Date()),
});

export const occasionRequests = mysqlTable("occasion_requests", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    userId: varchar("userId", { length: 255 }).notNull().references(() => users.id, { onDelete: "cascade" }),
    typeId: varchar("typeId", { length: 255 }).notNull().references(() => occasionTypes.id),
    organizationId: varchar("organizationId", { length: 255 }).notNull().references(() => organizations.id),

    date: timestamp("date", { mode: "date", fsp: 3 }).notNull(),
    time: varchar("time", { length: 255 }).notNull(), // e.g. "10:00 AM"
    venue: varchar("venue", { length: 255 }).notNull(),
    address: text("address").notNull(),

    role: occasionRoleEnum.notNull(),
    certificateNeeded: boolean("certificateNeeded").default(false),

    status: occasionRequestStatusEnum.default('PENDING'),
    paymentStatus: paymentStatusEnum.default('PENDING'),
    amount: decimal("amount", { precision: 10, scale: 2 }).default("0.00"), // Fee to pay

    details: json("details"), // { husbandName, wifeName, babyName, etc. }
    certificateNo: varchar("certificateNo", { length: 255 }), // Generated upon approval/completion

    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: timestamp("updatedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`).$defaultFn(() => new Date()).$onUpdateFn(() => new Date()),
});



// Meetings Module
export const meetings = mysqlTable("meetings", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    title: varchar("title", { length: 255 }).notNull(),
    description: text("description"),
    organizationId: varchar("organizationId", { length: 255 }).notNull().references(() => organizations.id),
    scheduledAt: timestamp("scheduledAt", { mode: "date", fsp: 3 }).notNull(), // Start Time
    endAt: timestamp("endAt", { mode: "date", fsp: 3 }), // Expected End Time (optional)
    venue: varchar("venue", { length: 255 }), // Physical or Online Link
    isOnline: boolean("isOnline").default(false),
    meetingLink: varchar("meetingLink", { length: 500 }),
    virtualRoomId: varchar("virtualRoomId", { length: 500 }),
    recordingUrl: varchar("recordingUrl", { length: 500 }),
    isLocked: boolean("isLocked").default(false),
    isInstantCall: boolean("isInstantCall").default(false), // Ephemeral ad-hoc call (auto-expires at endAt)
    groupId: varchar("groupId", { length: 255 }), // Link to a specific meeting group
    programmeId: varchar("programmeId", { length: 255 }), // Link to an auto-generated virtual workshop
    staticAttendanceToken: varchar("staticAttendanceToken", { length: 255 }),
    attendanceWindow: int("attendanceWindow").default(30), // minutes until considered late
    targetAudience: meetingTargetAudienceEnum.default('ALL_MEMBERS_JURISDICTION'),
    
    shareCode: varchar("shareCode", { length: 100 }), // For live guest join (not unique to allow series reuse)
    recordingShareCode: varchar("recordingShareCode", { length: 100 }), // For secure recording playback
    egressId: varchar("egressId", { length: 255 }), // LiveKit Egress Job ID

    seriesId: varchar("seriesId", { length: 255 }), // Groups recurring meetings
    frequency: mysqlEnum('frequency', ['ONCE', 'WEEKLY', 'BI_WEEKLY', 'MONTHLY', 'CUSTOM']).default('ONCE'),
    rruleString: varchar("rruleString", { length: 500 }),

    status: mysqlEnum('status', ['SCHEDULED', 'ONGOING', 'ENDED', 'CANCELLED']).default('SCHEDULED'),
    createdBy: varchar("createdBy", { length: 255 }).notNull().references(() => users.id),

    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: timestamp("updatedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`).$defaultFn(() => new Date()).$onUpdateFn(() => new Date()),
});

export const meetingGroups = mysqlTable("meeting_groups", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    organizationId: varchar("organizationId", { length: 255 }).notNull().references(() => organizations.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 255 }).notNull(),
    description: text("description"),
    dynamicRules: json("dynamicRules"), // e.g. { includeAllStateOfficials: true, includeAllLGAAdmins: true }
    isActive: boolean("isActive").default(true),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: timestamp("updatedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`).$defaultFn(() => new Date()).$onUpdateFn(() => new Date()),
});

export const meetingGroupMembers = mysqlTable("meeting_group_members", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    groupId: varchar("groupId", { length: 255 }).notNull().references(() => meetingGroups.id, { onDelete: "cascade" }),
    userId: varchar("userId", { length: 255 }).notNull().references(() => users.id, { onDelete: "cascade" }),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
}, (t) => ({
    unq: uniqueIndex("meeting_group_member_unique").on(t.groupId, t.userId),
}));

export const meetingAttendances = mysqlTable("meeting_attendances", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    meetingId: varchar("meetingId", { length: 255 }).notNull().references(() => meetings.id, { onDelete: "cascade" }),
    userId: varchar("userId", { length: 255 }).notNull().references(() => users.id, { onDelete: "cascade" }),

    status: mysqlEnum('status', ['INVITED', 'ACCEPTED', 'DECLINED', 'PRESENT', 'ABSENT']).default('INVITED'),

    joinedAt: timestamp("joinedAt", { mode: "date", fsp: 3 }), // Digital check-in
    leftAt: timestamp("leftAt", { mode: "date", fsp: 3 }), // Digital check-out

    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: timestamp("updatedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`).$defaultFn(() => new Date()).$onUpdateFn(() => new Date()),
}, (t) => ({
    unq: uniqueIndex("meeting_attendance_unique").on(t.meetingId, t.userId),
}));

export const meetingDocs = mysqlTable("meeting_docs", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    meetingId: varchar("meetingId", { length: 255 }).notNull().references(() => meetings.id, { onDelete: "cascade" }),
    userId: varchar("userId", { length: 255 }).notNull().references(() => users.id), // Uploader

    title: varchar("title", { length: 255 }).notNull(),
    url: varchar("url", { length: 500 }).notNull(),
    type: mysqlEnum('type', ['AGENDA', 'MINUTES', 'MEMBER_REPORT', 'OTHER']).default('OTHER'),
    submissionStatus: mysqlEnum('submissionStatus', ['ON_TIME', 'LATE']).default('ON_TIME'),

    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
});

// Generic CMS Pages
export const pages = mysqlTable("pages", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    organizationId: varchar("organizationId", { length: 255 }).notNull().references(() => organizations.id, { onDelete: "cascade" }),
    slug: varchar("slug", { length: 255 }).notNull(), // Unique per org
    title: varchar("title", { length: 255 }).notNull(),
    content: text("content"), // Long text for HTML content
    isPublished: boolean("isPublished").default(false),
    metadata: json("metadata"), // SEO Title, Description, OG Image etc.
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: timestamp("updatedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`).$defaultFn(() => new Date()).$onUpdateFn(() => new Date()),
}, (t) => ({
    orgSlugIdx: uniqueIndex("org_slug_idx").on(t.organizationId, t.slug),
}));

// Programmes
export const programmes = mysqlTable("programmes", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    organizationId: varchar("organizationId", { length: 255 }).notNull().references(() => organizations.id),
    title: varchar("title", { length: 255 }).notNull(),
    description: text("description").notNull(),
    venue: varchar("venue", { length: 255 }).notNull(),
    startDate: timestamp("startDate", { mode: "date", fsp: 3 }).notNull(),
    endDate: timestamp("endDate", { mode: "date", fsp: 3 }),
    time: varchar("time", { length: 255 }), // e.g. "10:00 AM"
    level: orgLevelEnum.notNull(), // Derived from org level at creation
    targetAudience: targetAudienceEnum.default('PUBLIC'),

    status: programmeStatusEnum.default('DRAFT'),

    // Approval Workflow
    approvedStateBy: varchar("approvedStateBy", { length: 255 }).references(() => users.id),
    approvedStateAt: timestamp("approvedStateAt", { mode: "date", fsp: 3 }),
    approvedNationalBy: varchar("approvedNationalBy", { length: 255 }).references(() => users.id),
    approvedNationalAt: timestamp("approvedNationalAt", { mode: "date", fsp: 3 }),

    organizingOfficeId: varchar("organizingOfficeId", { length: 255 }).references(() => offices.id),
    organizingOfficialId: varchar("organizingOfficialId", { length: 255 }).references(() => officials.id),
    seriesId: varchar("seriesId", { length: 255 }), // Added for recurring programmes grouping
    // Year Planner Fields
    format: programmeFormatEnum.default('PHYSICAL'),
    meetingUrl: varchar("meetingUrl", { length: 500 }),
    frequency: programmeFrequencyEnum.default('ONCE'),
    objectives: text("objectives"),
    budget: decimal("budget", { precision: 15, scale: 2 }).default("0.00"),
    committee: varchar("committee", { length: 255 }),
    additionalInfo: text("additionalInfo"),
    rruleString: varchar("rruleString", { length: 500 }),

    isLateSubmission: boolean("isLateSubmission").default(false),
    isPublic: boolean("isPublic").default(true),

    paymentRequired: boolean("paymentRequired").default(false),
    allowInstallments: boolean("allowInstallments").default(false),
    minInstallmentAmount: decimal("minInstallmentAmount", { precision: 10, scale: 2 }).default("0.00"),
    amount: decimal("amount", { precision: 10, scale: 2 }).default("0.00"),
    earlyBirdAmount: decimal("earlyBirdAmount", { precision: 10, scale: 2 }),
    earlyBirdDeadline: timestamp("earlyBirdDeadline", { mode: "date", fsp: 3 }),
    hasCertificate: boolean("hasCertificate").default(false),
    certTemplateType: certTemplateTypeEnum.default('TMC_ONLY'),
    certTmcSignature: varchar("certTmcSignature", { length: 500 }),
    certTmcSignatory: varchar("certTmcSignatory", { length: 255 }),
    certPartnerName: varchar("certPartnerName", { length: 255 }),
    certPartnerLogo: varchar("certPartnerLogo", { length: 500 }),
    certPartnerSignature: varchar("certPartnerSignature", { length: 500 }),
    certPartnerSignatory: varchar("certPartnerSignatory", { length: 255 }),
    rejectionReason: text("rejectionReason"),
    staticAttendanceToken: varchar("staticAttendanceToken", { length: 255 }),
    attendanceWindow: int("attendanceWindow").default(3),
    waiverCode: varchar("waiverCode", { length: 255 }),

    feedbackFields: json("feedbackFields"),
    isRecurringAdmin: boolean("isRecurringAdmin").default(false),
    isArchive: boolean("isArchive").default(false),
    recurrenceType: recurrenceTypeEnum.default('BY_DATE'),
    weekDay: int("weekDay"),
    weekOrdinal: int("weekOrdinal"),
    flyerUrl: varchar("flyerUrl", { length: 500 }),
    pricingTiers: json("pricingTiers"),
    paystackSubaccountCode: varchar("paystackSubaccountCode", { length: 255 }),
    progBankName: varchar("progBankName", { length: 255 }),
    progBankCode: varchar("progBankCode", { length: 100 }),
    progBankAccountNumber: varchar("progBankAccountNumber", { length: 50 }),
    progBankAccountName: varchar("progBankAccountName", { length: 255 }),
    nextActionTicker: varchar("nextActionTicker", { length: 500 }),
    assessmentConfig: json("assessmentConfig"),
    createdBy: varchar("createdBy", { length: 255 }).notNull().references(() => users.id),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: timestamp("updatedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`).$defaultFn(() => new Date()).$onUpdateFn(() => new Date()),
});

// Programme Registrations
// Programme Camp Zones (Multi-site Camp Operations, e.g. NITP 1448 4 Zones)
export const programmeCampZones = mysqlTable("programme_camp_zones", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    programmeId: varchar("programmeId", { length: 255 }).notNull().references(() => programmes.id, { onDelete: "cascade" }),
    code: varchar("code", { length: 50 }).notNull(), // e.g. 'SW1', 'SW2', 'SS', 'NORTH'
    name: varchar("name", { length: 255 }).notNull(), // e.g. 'South West Zone 1'
    venueName: varchar("venueName", { length: 255 }),
    address: text("address"),
    state: varchar("state", { length: 100 }),
    contactPhone: varchar("contactPhone", { length: 100 }),
    nextActionTicker: text("nextActionTicker"),
    assignedStates: json("assignedStates").$type<string[]>(),
    isActive: boolean("isActive").default(true),
    sortOrder: int("sortOrder").default(0),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: timestamp("updatedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`).$defaultFn(() => new Date()).$onUpdateFn(() => new Date()),
});

export const programmeCampZoneOfficers = mysqlTable("programme_camp_zone_officers", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    programmeId: varchar("programmeId", { length: 255 }).notNull().references(() => programmes.id, { onDelete: "cascade" }),
    campZoneId: varchar("campZoneId", { length: 255 }).notNull().references(() => programmeCampZones.id, { onDelete: "cascade" }),
    userId: varchar("userId", { length: 255 }).notNull().references(() => users.id, { onDelete: "cascade" }),
    role: varchar("role", { length: 50 }).notNull().default("ZONE_COORDINATOR"), // 'ZONE_COORDINATOR', 'WELFARE', 'SECURITY', 'BUSINESS', 'SUPERVISORY', 'MEDIA', 'CHECKIN'
    assignedBy: varchar("assignedBy", { length: 255 }).references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
});

export const programmeRegistrations = mysqlTable("programme_registrations", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    programmeId: varchar("programmeId", { length: 255 }).notNull().references(() => programmes.id, { onDelete: "cascade" }),
    campZoneId: varchar("campZoneId", { length: 255 }).references(() => programmeCampZones.id, { onDelete: "set null" }),
    campClassId: varchar("campClassId", { length: 255 }),
    userId: varchar("userId", { length: 255 }).references(() => users.id, { onDelete: "set null" }), // Can be non-member user
    memberId: varchar("memberId", { length: 255 }).references(() => members.id, { onDelete: "set null" }), // Linked member profile if exists

    name: varchar("name", { length: 255 }).notNull(), // Snapshot in case user deleted
    email: varchar("email", { length: 255 }).notNull(),
    phone: varchar("phone", { length: 255 }),

    status: registrationStatusEnum.default('REGISTERED'),
    gender: varchar("gender", { length: 50 }),
    address: text("address"),
    amountPaid: decimal("amountPaid", { precision: 10, scale: 2 }).default("0.00"),
    paymentReference: varchar("paymentReference", { length: 255 }), // Paystack Ref
    certificateUrl: varchar("certificateUrl", { length: 500 }),
    certificateIssuedAt: timestamp("certificateIssuedAt", { mode: "date", fsp: 3 }),

    country: varchar("country", { length: 255 }).default("Nigeria"),
    state: varchar("state", { length: 255 }),
    lga: varchar("lga", { length: 255 }),
    branch: varchar("branch", { length: 255 }),
    registrationTier: varchar("registrationTier", { length: 255 }),
    
    checkInTime: timestamp("checkInTime", { mode: "date", fsp: 3 }),
    checkOutTime: timestamp("checkOutTime", { mode: "date", fsp: 3 }),
    checkInBy: varchar("checkInBy", { length: 255 }).references(() => users.id),
    checkOutBy: varchar("checkOutBy", { length: 255 }).references(() => users.id),
    checkInWaiver: boolean("checkInWaiver").default(false),
    lockedAmount: decimal("lockedAmount", { precision: 10, scale: 2 }), // effective amount locked at registration (early bird)
    lockedEarlyBirdDeadline: timestamp("lockedEarlyBirdDeadline", { mode: "date", fsp: 3 }), // EB window end that the locked price came from (null when locked price is normal/category price)
    // Bulk registration (paymaster registers multiple people at once)
    bulkGroupId: varchar("bulkGroupId", { length: 255 }).references(() => bulkRegistrationGroups.id, { onDelete: "set null" }),
    bulkClaimToken: varchar("bulkClaimToken", { length: 100 }),
    bulkClaimedAt: timestamp("bulkClaimedAt", { mode: "date", fsp: 3 }),
    // Blind sponsorship pool seat (claimed via sponsor code, names unknown upfront)
    sponsorPoolId: varchar("sponsorPoolId", { length: 255 }).references(() => programmeSponsorshipPools.id, { onDelete: "set null" }),

    // Corporate / entity registration (state/LGA/branch chapter pays once)
    isCorporateRegistration: boolean("is_corporate_registration").default(false),
    corporateEntityName: varchar("corporate_entity_name", { length: 255 }),
    delegationSize: int("delegation_size").default(1),

    registeredAt: timestamp("registeredAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
});

// Bulk registration groups: paymaster + payment for many representatives at once
export const bulkRegistrationStatusEnum = mysqlEnum('bulk_status', ['PENDING','PAID','PARTIALLY_PAID','REFUNDED']);

export const bulkRegistrationGroups = mysqlTable("bulk_registration_groups", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    programmeId: varchar("programmeId", { length: 255 }).notNull().references(() => programmes.id, { onDelete: "cascade" }),
    paymasterUserId: varchar("paymasterUserId", { length: 255 }).references(() => users.id, { onDelete: "set null" }),
    paymasterName: varchar("paymasterName", { length: 255 }).notNull(),
    paymasterEmail: varchar("paymasterEmail", { length: 255 }).notNull(),
    paymasterPhone: varchar("paymasterPhone", { length: 100 }),
    attendeeCount: int("attendeeCount").notNull(),
    amountPerAttendee: decimal("amountPerAttendee", { precision: 10, scale: 2 }).notNull(),
    totalAmount: decimal("totalAmount", { precision: 12, scale: 2 }).notNull(),
    currency: varchar("currency", { length: 10 }).default("NGN"),
    status: bulkRegistrationStatusEnum.default('PENDING'),
    paymentRef: varchar("paymentRef", { length: 255 }),
    paymentId: varchar("paymentId", { length: 255 }).references(() => payments.id, { onDelete: "set null" }),
    notes: text("notes"),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: timestamp("updatedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`).$defaultFn(() => new Date()).$onUpdateFn(() => new Date()),
});

// Phased early bird windows per programme (e.g. first EB 20–25 Sep ₦17,000; second EB 26–30 Sep ₦18,000).
// When tiers exist, the active tier price takes precedence over the legacy single earlyBirdAmount/Deadline.
export const programmeEarlyBirdTiers = mysqlTable("programme_early_bird_tiers", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    programmeId: varchar("programmeId", { length: 255 }).notNull().references(() => programmes.id, { onDelete: "cascade" }),
    label: varchar("label", { length: 100 }),
    startAt: timestamp("startAt", { mode: "date", fsp: 3 }),
    endAt: timestamp("endAt", { mode: "date", fsp: 3 }),
    amount: decimal("amount", { precision: 10, scale: 2 }).notNull(),
    sortOrder: int("sortOrder").default(0),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: timestamp("updatedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`).$defaultFn(() => new Date()).$onUpdateFn(() => new Date()),
}, (t) => ({
    programmeIdx: index("programme_eb_tiers_programme_idx").on(t.programmeId),
}));

export const programmeEarlyBirdTiersRelations = relations(programmeEarlyBirdTiers, ({ one }) => ({
    programme: one(programmes, { fields: [programmeEarlyBirdTiers.programmeId], references: [programmes.id] }),
}));

// Blind sponsorship pools: a philanthropist pays for N unnamed seats upfront;
// members self-register against the pool with the sponsor code (first-come).
export const sponsorshipStatusEnum = mysqlEnum('sponsorship_status', ['PENDING', 'PAID', 'CANCELLED']);

export const programmeSponsorshipPools = mysqlTable("programme_sponsorship_pools", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    programmeId: varchar("programmeId", { length: 255 }).notNull().references(() => programmes.id, { onDelete: "cascade" }),
    sponsorUserId: varchar("sponsorUserId", { length: 255 }).references(() => users.id, { onDelete: "set null" }),
    sponsorName: varchar("sponsorName", { length: 255 }).notNull(),
    sponsorEmail: varchar("sponsorEmail", { length: 255 }).notNull(),
    sponsorPhone: varchar("sponsorPhone", { length: 100 }),
    seatCount: int("seatCount").notNull(),
    seatsClaimed: int("seatsClaimed").default(0),
    amountPerSeat: decimal("amountPerSeat", { precision: 10, scale: 2 }).notNull(),
    totalAmount: decimal("totalAmount", { precision: 12, scale: 2 }).notNull(),
    currency: varchar("currency", { length: 10 }).default("NGN"),
    status: sponsorshipStatusEnum.default('PENDING'),
    sponsorCode: varchar("sponsorCode", { length: 20 }).notNull(),
    paymentRef: varchar("paymentRef", { length: 255 }),
    paymentId: varchar("paymentId", { length: 255 }).references(() => payments.id, { onDelete: "set null" }),
    notes: text("notes"),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: timestamp("updatedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`).$defaultFn(() => new Date()).$onUpdateFn(() => new Date()),
}, (t) => ({
    programmeIdx: index("programme_sponsor_pool_programme_idx").on(t.programmeId),
    codeIdx: uniqueIndex("programme_sponsor_pool_code_unique").on(t.sponsorCode),
}));

export const programmeSponsorshipPoolsRelations = relations(programmeSponsorshipPools, ({ one, many }) => ({
    programme: one(programmes, { fields: [programmeSponsorshipPools.programmeId], references: [programmes.id] }),
    sponsor: one(users, { fields: [programmeSponsorshipPools.sponsorUserId], references: [users.id] }),
    payment: one(payments, { fields: [programmeSponsorshipPools.paymentId], references: [payments.id] }),
    claims: many(programmeRegistrations),
}));

// Immutable Audit Log for Admin Payment Resolutions (Individual, Bulk, Sponsor)
export const programmePaymentResolutions = mysqlTable("programme_payment_resolutions", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    programmeId: varchar("programmeId", { length: 255 }).notNull().references(() => programmes.id, { onDelete: "cascade" }),
    adminUserId: varchar("adminUserId", { length: 255 }).notNull().references(() => users.id, { onDelete: "cascade" }),
    targetType: varchar("targetType", { length: 30 }).notNull(), // 'INDIVIDUAL' | 'BULK' | 'SPONSOR'
    targetId: varchar("targetId", { length: 255 }).notNull(),
    action: varchar("action", { length: 80 }).notNull(),
    amountDelta: decimal("amountDelta", { precision: 12, scale: 2 }).default("0.00"),
    paymentReference: varchar("paymentReference", { length: 255 }),
    reason: text("reason"),
    beforeJson: json("beforeJson"),
    afterJson: json("afterJson"),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
}, (t) => ({
    programmeIdx: index("idx_prog_pay_res_prog").on(t.programmeId),
    targetIdx: index("idx_prog_pay_res_target").on(t.targetType, t.targetId),
}));

// Digital Camp Clinic & Pharmacy Queue Visits
export const programmeClinicVisits = mysqlTable("programme_clinic_visits", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    programmeId: varchar("programmeId", { length: 255 }).notNull().references(() => programmes.id, { onDelete: "cascade" }),
    campZoneId: varchar("campZoneId", { length: 255 }).references(() => programmeCampZones.id, { onDelete: "set null" }),
    registrationId: varchar("registrationId", { length: 255 }).references(() => programmeRegistrations.id, { onDelete: "set null" }),
    userId: varchar("userId", { length: 255 }).references(() => users.id, { onDelete: "set null" }),

    queueCode: varchar("queueCode", { length: 40 }).notNull(),
    queueSequence: int("queueSequence").notNull().default(1),
    visitDate: varchar("visitDate", { length: 10 }).notNull(), // YYYY-MM-DD

    patientName: varchar("patientName", { length: 255 }).notNull(),
    patientEmail: varchar("patientEmail", { length: 255 }),
    patientPhone: varchar("patientPhone", { length: 100 }),
    gender: varchar("gender", { length: 30 }),
    age: varchar("age", { length: 20 }),

    priority: varchar("priority", { length: 20 }).notNull().default("NORMAL"), // NORMAL | URGENT | EMERGENCY
    status: varchar("status", { length: 40 }).notNull().default("WAITING_FOR_DOCTOR"),
    // WAITING_FOR_DOCTOR | WITH_DOCTOR | SENT_TO_PHARMACY | READY_FOR_PICKUP | IN_OBSERVATION | REFERRED | COMPLETED | CANCELLED

    vitals: json("vitals"), // { bp?, temp?, pulse?, weight? }
    complaint: text("complaint"),
    clinicalNotes: text("clinicalNotes"),
    diagnosis: text("diagnosis"),
    prescriptions: json("prescriptions"), // Array<{ drug, dosage, frequency, duration, instructions? }>
    pharmacyNotes: text("pharmacyNotes"),

    notifyEmail: boolean("notifyEmail").default(true),
    notifySms: boolean("notifySms").default(false),

    doctorId: varchar("doctorId", { length: 255 }).references(() => users.id, { onDelete: "set null" }),
    doctorName: varchar("doctorName", { length: 255 }),
    pharmacistId: varchar("pharmacistId", { length: 255 }).references(() => users.id, { onDelete: "set null" }),
    pharmacistName: varchar("pharmacistName", { length: 255 }),

    checkedInAt: timestamp("checkedInAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    consultationStartedAt: timestamp("consultationStartedAt", { mode: "date", fsp: 3 }),
    sentToPharmacyAt: timestamp("sentToPharmacyAt", { mode: "date", fsp: 3 }),
    readyForPickupAt: timestamp("readyForPickupAt", { mode: "date", fsp: 3 }),
    dispensedAt: timestamp("dispensedAt", { mode: "date", fsp: 3 }),

    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: timestamp("updatedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`).$defaultFn(() => new Date()).$onUpdateFn(() => new Date()),
}, (t) => ({
    progIdx: index("idx_clinic_prog").on(t.programmeId),
    zoneIdx: index("idx_clinic_zone").on(t.campZoneId),
    statusIdx: index("idx_clinic_status").on(t.programmeId, t.status),
    codeIdx: index("idx_clinic_code").on(t.programmeId, t.queueCode),
}));

// Camp Classes (e.g. Mini-Professional, Professional, Artisan, Elders, Arabist)
export const programmeClasses = mysqlTable("programme_classes", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    programmeId: varchar("programmeId", { length: 255 }).notNull().references(() => programmes.id, { onDelete: "cascade" }),
    code: varchar("code", { length: 40 }).notNull(),
    name: varchar("name", { length: 255 }).notNull(),
    description: text("description"),
    language: varchar("language", { length: 50 }).default("English"),
    capacity: int("capacity"),
    isActive: boolean("isActive").default(true),
    sortOrder: int("sortOrder").default(0),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: timestamp("updatedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`).$defaultFn(() => new Date()).$onUpdateFn(() => new Date()),
}, (t) => ({
    progIdx: index("idx_prog_classes_prog").on(t.programmeId),
    progCodeUniq: uniqueIndex("uq_prog_classes_code").on(t.programmeId, t.code),
}));

// Lecture-Based or End-of-Camp Assessments (CBT, Short Theory, or Hybrid)
export const programmeAssessments = mysqlTable("programme_assessments", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    programmeId: varchar("programmeId", { length: 255 }).notNull().references(() => programmes.id, { onDelete: "cascade" }),
    campClassId: varchar("campClassId", { length: 255 }).references(() => programmeClasses.id, { onDelete: "set null" }),
    scheduleId: varchar("scheduleId", { length: 255 }).references(() => programmeSchedules.id, { onDelete: "set null" }), // null = End-of-Camp Exam
    title: varchar("title", { length: 255 }).notNull(),
    description: text("description"),
    type: varchar("type", { length: 30 }).notNull().default("HYBRID"), // CBT | THEORY | HYBRID
    scope: varchar("scope", { length: 30 }).notNull().default("LECTURE"), // LECTURE | FINAL_EXAM
    durationMinutes: int("durationMinutes").default(30),
    passMarkPercent: int("passMarkPercent").default(55),
    weightPercent: int("weightPercent").default(100),
    maxAttempts: int("maxAttempts").default(1),
    shuffleQuestions: boolean("shuffleQuestions").default(true),
    isPublished: boolean("isPublished").default(false),
    startsAt: timestamp("startsAt", { mode: "date", fsp: 3 }),
    endsAt: timestamp("endsAt", { mode: "date", fsp: 3 }),
    createdBy: varchar("createdBy", { length: 255 }).references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: timestamp("updatedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`).$defaultFn(() => new Date()).$onUpdateFn(() => new Date()),
}, (t) => ({
    progIdx: index("idx_prog_assess_prog").on(t.programmeId),
    classIdx: index("idx_prog_assess_class").on(t.campClassId),
    schedIdx: index("idx_prog_assess_sched").on(t.scheduleId),
}));

// Assessment Questions (MCQ, True/False, Short Theory)
export const programmeAssessmentQuestions = mysqlTable("programme_assessment_questions", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    assessmentId: varchar("assessmentId", { length: 255 }).notNull().references(() => programmeAssessments.id, { onDelete: "cascade" }),
    questionType: varchar("questionType", { length: 30 }).notNull().default("MCQ"), // MCQ | TRUE_FALSE | SHORT_THEORY
    prompt: text("prompt").notNull(),
    optionsJson: json("optionsJson"), // string[] for MCQ / TRUE_FALSE
    correctOptionIndex: int("correctOptionIndex"),
    modelAnswer: text("modelAnswer"), // Reference answer for theory grading
    rubricKeywords: json("rubricKeywords"), // string[] keywords for open-source AI / rubric pre-scoring
    maxMarks: decimal("maxMarks", { precision: 6, scale: 2 }).notNull().default("1.00"),
    sortOrder: int("sortOrder").default(0),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
}, (t) => ({
    assessIdx: index("idx_prog_assess_q_assess").on(t.assessmentId),
}));

// Delegate Attempts per Assessment
export const programmeAssessmentAttempts = mysqlTable("programme_assessment_attempts", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    programmeId: varchar("programmeId", { length: 255 }).notNull().references(() => programmes.id, { onDelete: "cascade" }),
    assessmentId: varchar("assessmentId", { length: 255 }).notNull().references(() => programmeAssessments.id, { onDelete: "cascade" }),
    registrationId: varchar("registrationId", { length: 255 }).notNull().references(() => programmeRegistrations.id, { onDelete: "cascade" }),
    userId: varchar("userId", { length: 255 }).references(() => users.id, { onDelete: "set null" }),
    attemptNumber: int("attemptNumber").notNull().default(1),
    startedAt: timestamp("startedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    submittedAt: timestamp("submittedAt", { mode: "date", fsp: 3 }),
    durationSeconds: int("durationSeconds").default(0),
    autoScore: decimal("autoScore", { precision: 8, scale: 2 }).default("0.00"),
    theoryScore: decimal("theoryScore", { precision: 8, scale: 2 }).default("0.00"),
    totalScore: decimal("totalScore", { precision: 8, scale: 2 }).default("0.00"),
    maxScore: decimal("maxScore", { precision: 8, scale: 2 }).default("0.00"),
    percentage: decimal("percentage", { precision: 6, scale: 2 }).default("0.00"),
    gradingStatus: varchar("gradingStatus", { length: 40 }).notNull().default("IN_PROGRESS"), // IN_PROGRESS | PENDING_THEORY_GRADING | GRADED
    passed: boolean("passed").default(false),
    gradedBy: varchar("gradedBy", { length: 255 }).references(() => users.id, { onDelete: "set null" }),
    gradedAt: timestamp("gradedAt", { mode: "date", fsp: 3 }),
}, (t) => ({
    progIdx: index("idx_prog_att_prog").on(t.programmeId),
    assessIdx: index("idx_prog_att_assess").on(t.assessmentId),
    regIdx: index("idx_prog_att_reg").on(t.registrationId),
}));

// Individual Question Answers per Attempt
export const programmeAssessmentAnswers = mysqlTable("programme_assessment_answers", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    attemptId: varchar("attemptId", { length: 255 }).notNull().references(() => programmeAssessmentAttempts.id, { onDelete: "cascade" }),
    questionId: varchar("questionId", { length: 255 }).notNull().references(() => programmeAssessmentQuestions.id, { onDelete: "cascade" }),
    selectedOptionIndex: int("selectedOptionIndex"),
    theoryAnswerText: text("theoryAnswerText"),
    marksAwarded: decimal("marksAwarded", { precision: 6, scale: 2 }),
    aiSuggestedMarks: decimal("aiSuggestedMarks", { precision: 6, scale: 2 }),
    aiRationale: text("aiRationale"),
    graderComment: text("graderComment"),
    isAutoGraded: boolean("isAutoGraded").default(false),
    updatedAt: timestamp("updatedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`).$defaultFn(() => new Date()).$onUpdateFn(() => new Date()),
}, (t) => ({
    attIdx: index("idx_prog_ans_att").on(t.attemptId),
    qIdx: index("idx_prog_ans_q").on(t.questionId),
    attQUniq: uniqueIndex("uq_prog_ans_att_q").on(t.attemptId, t.questionId),
}));

// Official Letterhead Configurations per Jurisdiction (National, State, LG, District, Branch)
export const organizationLetterheads = mysqlTable("organization_letterheads", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    organizationId: varchar("organizationId", { length: 255 }).notNull().references(() => organizations.id, { onDelete: "cascade" }),
    jurisdictionType: varchar("jurisdictionType", { length: 40 }).notNull().default("BRANCH"), // NATIONAL | STATE | LOCAL_GOVERNMENT | DISTRICT | BRANCH
    displayTitle: varchar("displayTitle", { length: 255 }).notNull(), // e.g. "LAGOS STATE", "OGIJO BRANCH", "NATIONAL HEADQUARTERS"
    bismillahText: varchar("bismillahText", { length: 255 }).default("In the name of Allah, The Beneficent, The Merciful"),
    mottoText: varchar("mottoText", { length: 255 }).default("Motto: Intansurullah Yansur'kum"),
    addressLine1: varchar("addressLine1", { length: 500 }),
    addressLine2: varchar("addressLine2", { length: 500 }), // e.g. P.O.Box: Unilag 1232 Akoka
    phoneNumbers: varchar("phoneNumbers", { length: 255 }),
    email: varchar("email", { length: 255 }),
    website: varchar("website", { length: 255 }),
    defaultSignatory1Name: varchar("defaultSignatory1Name", { length: 255 }),
    defaultSignatory1Title: varchar("defaultSignatory1Title", { length: 255 }),
    defaultSignatory1Image: text("defaultSignatory1Image"),
    defaultSignatory2Name: varchar("defaultSignatory2Name", { length: 255 }),
    defaultSignatory2Title: varchar("defaultSignatory2Title", { length: 255 }),
    defaultSignatory2Image: text("defaultSignatory2Image"),
    updatedBy: varchar("updatedBy", { length: 255 }).references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: timestamp("updatedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`).$defaultFn(() => new Date()).$onUpdateFn(() => new Date()),
}, (t) => ({
    orgUniq: uniqueIndex("uq_org_letterhead_org").on(t.organizationId),
}));

// Official Letters Composed by Officials Using Jurisdiction Letterheads
export const officialLetters = mysqlTable("official_letters", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    organizationId: varchar("organizationId", { length: 255 }).notNull().references(() => organizations.id, { onDelete: "cascade" }),
    letterheadId: varchar("letterheadId", { length: 255 }).references(() => organizationLetterheads.id, { onDelete: "set null" }),
    authorUserId: varchar("authorUserId", { length: 255 }).notNull().references(() => users.id, { onDelete: "cascade" }),

    jurisdictionType: varchar("jurisdictionType", { length: 40 }).notNull().default("BRANCH"),
    letterheadSnapshot: json("letterheadSnapshot"), // snapshot of letterhead details at time of letter

    referenceNo: varchar("referenceNo", { length: 120 }),
    letterDate: varchar("letterDate", { length: 80 }),
    hijriDate: varchar("hijriDate", { length: 120 }),

    recipientName: varchar("recipientName", { length: 255 }),
    recipientTitle: varchar("recipientTitle", { length: 255 }),
    recipientAddress: text("recipientAddress"),

    salutation: varchar("salutation", { length: 255 }).default("Assalamu alaykum warahmatullahi wabarakatuh,"),
    subject: varchar("subject", { length: 500 }).notNull(),
    bodyHtml: text("bodyHtml").notNull(),
    closing: varchar("closing", { length: 255 }).default("Wassalamu alaykum,"),

    // Dual Signatory Support (User can use 1 or both)
    useSecondSignatory: boolean("useSecondSignatory").default(false),
    signatory1Name: varchar("signatory1Name", { length: 255 }),
    signatory1Title: varchar("signatory1Title", { length: 255 }),
    signatory1Image: text("signatory1Image"),
    signatory2Name: varchar("signatory2Name", { length: 255 }),
    signatory2Title: varchar("signatory2Title", { length: 255 }),
    signatory2Image: text("signatory2Image"),

    ccList: text("ccList"),
    status: varchar("status", { length: 30 }).notNull().default("DRAFT"), // DRAFT | FINALIZED
    shareToken: varchar("shareToken", { length: 64 }),

    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: timestamp("updatedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`).$defaultFn(() => new Date()).$onUpdateFn(() => new Date()),
}, (t) => ({
    orgIdx: index("idx_letters_org").on(t.organizationId),
    authorIdx: index("idx_letters_author").on(t.authorUserId),
    shareIdx: uniqueIndex("uq_letters_share_token").on(t.shareToken),
}));

// Programme Reports
export const programmeReports = mysqlTable("programme_reports", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    programmeId: varchar("programmeId", { length: 255 }).notNull().unique().references(() => programmes.id, { onDelete: "cascade" }),

    summary: text("summary").notNull(),
    challenges: text("challenges"),
    comments: text("comments"),

    attendeesMale: int("attendeesMale").default(0),
    attendeesFemale: int("attendeesFemale").default(0),
    amountSpent: decimal("amountSpent", { precision: 15, scale: 2 }).default("0.00"), // Expenses for the event

    startTime: varchar("startTime", { length: 255 }),
    endTime: varchar("endTime", { length: 255 }),
    lecturers: text("lecturers"),
    topic: text("topic"),

    images: json("images"), // Array of image URLs
    metadata: json("metadata"), // Structured NADMIN report details: demographics, activities, KPIs, resolutions, financials, recommendations

    submittedBy: varchar("submittedBy", { length: 255 }).notNull().references(() => users.id),
    submittedAt: timestamp("submittedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
});

// Programme Materials
export const programmeMaterials = mysqlTable("programme_materials", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    programmeId: varchar("programmeId", { length: 255 }).notNull().references(() => programmes.id, { onDelete: "cascade" }),
    title: varchar("title", { length: 255 }).notNull(),
    url: varchar("url", { length: 500 }).notNull(),
    fileType: varchar("fileType", { length: 100 }), // pdf, doc, slides, video
    uploadedBy: varchar("uploadedBy", { length: 255 }).references(() => users.id),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
});

export const programmeFeedbackSubmissions = mysqlTable("programme_feedback_submissions", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    programmeId: varchar("programmeId", { length: 255 }).notNull().references(() => programmes.id, { onDelete: "cascade" }),
    userId: varchar("userId", { length: 255 }).references(() => users.id),
    data: json("data").notNull(),
    submittedAt: timestamp("submittedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
});

// Camp Food Timetable / Meal Schedules
export const programmeMealSchedules = mysqlTable("programme_meal_schedules", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    programmeId: varchar("programmeId", { length: 255 }).notNull().references(() => programmes.id, { onDelete: "cascade" }),
    campZoneId: varchar("campZoneId", { length: 255 }).references(() => programmeCampZones.id, { onDelete: "set null" }),
    campClassId: varchar("campClassId", { length: 255 }),
    dayNumber: int("dayNumber").notNull().default(1),
    date: varchar("date", { length: 100 }), // e.g. "Thu, Dec 24, 2026"
    mealType: varchar("mealType", { length: 50 }).notNull(), // 'BREAKFAST', 'LUNCH', 'DINNER', 'SAHUR', 'IFTAR'
    menuTitle: varchar("menuTitle", { length: 255 }).notNull(),
    description: text("description"),
    servingTime: varchar("servingTime", { length: 100 }), // e.g. "7:00 AM - 8:30 AM"
    venue: varchar("venue", { length: 255 }).default("Main Dining Hall"),
    isActive: boolean("isActive").default(true),
    createdBy: varchar("createdBy", { length: 255 }).references(() => users.id),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: timestamp("updatedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`).$defaultFn(() => new Date()).$onUpdateFn(() => new Date()),
});

// Camp Food / Meal Quality Ratings
export const programmeMealRatings = mysqlTable("programme_meal_ratings", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    mealScheduleId: varchar("mealScheduleId", { length: 255 }).notNull().references(() => programmeMealSchedules.id, { onDelete: "cascade" }),
    programmeId: varchar("programmeId", { length: 255 }).notNull().references(() => programmes.id, { onDelete: "cascade" }),
    campZoneId: varchar("campZoneId", { length: 255 }).references(() => programmeCampZones.id, { onDelete: "set null" }),
    registrationId: varchar("registrationId", { length: 255 }),
    userId: varchar("userId", { length: 255 }).references(() => users.id),
    raterName: varchar("raterName", { length: 255 }),
    rating: int("rating").notNull(), // 1 to 5
    tasteRating: int("tasteRating"), // 1 to 5
    portionRating: int("portionRating"), // 1 to 5
    timingRating: int("timingRating"), // 1 to 5
    hygieneRating: int("hygieneRating"), // 1 to 5
    comment: text("comment"),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
});

// "As I See It" - Real-time Camp Observations & Suggestions Box
export const programmeCampObservations = mysqlTable("programme_camp_observations", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    programmeId: varchar("programmeId", { length: 255 }).notNull().references(() => programmes.id, { onDelete: "cascade" }),
    campZoneId: varchar("campZoneId", { length: 255 }).references(() => programmeCampZones.id, { onDelete: "set null" }),
    registrationId: varchar("registrationId", { length: 255 }),
    userId: varchar("userId", { length: 255 }).references(() => users.id),
    submitterName: varchar("submitterName", { length: 255 }),
    isAnonymous: boolean("isAnonymous").default(false),
    category: varchar("category", { length: 100 }).notNull(), // 'SANITATION', 'SECURITY', 'WELFARE', 'ACCOMMODATION', 'LECTURES', 'AUDIO_VISUAL', 'MEDICAL', 'GENERAL'
    title: varchar("title", { length: 255 }).notNull(),
    description: text("description").notNull(),
    urgency: varchar("urgency", { length: 50 }).default('MEDIUM'), // 'LOW', 'MEDIUM', 'HIGH', 'URGENT'
    status: varchar("status", { length: 50 }).default('PENDING'), // 'PENDING', 'INVESTIGATING', 'RESOLVED', 'FLAGGED_FOR_FINAL_DAY'
    adminNotes: text("adminNotes"),
    actionTaken: text("actionTaken"),
    resolvedBy: varchar("resolvedBy", { length: 255 }).references(() => users.id),
    resolvedAt: timestamp("resolvedAt", { mode: "date", fsp: 3 }),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: timestamp("updatedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`).$defaultFn(() => new Date()).$onUpdateFn(() => new Date()),
});

// Programme Schedule / Daily Agenda
export const programmeSchedules = mysqlTable("programme_schedules", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    programmeId: varchar("programmeId", { length: 255 }).notNull().references(() => programmes.id, { onDelete: "cascade" }),
    campZoneId: varchar("campZoneId", { length: 255 }).references(() => programmeCampZones.id, { onDelete: "set null" }),
    campClassId: varchar("campClassId", { length: 255 }),
    dayNumber: int("dayNumber").notNull().default(1),
    date: varchar("date", { length: 100 }), // e.g. "Day 1 - Thu, Dec 24, 2026"
    startTime: varchar("startTime", { length: 50 }).notNull(), // e.g. "09:00 AM"
    endTime: varchar("endTime", { length: 50 }), // e.g. "11:00 AM"
    title: varchar("title", { length: 255 }).notNull(),
    speaker: varchar("speaker", { length: 255 }),
    venue: varchar("venue", { length: 255 }),
    category: varchar("category", { length: 100 }).default('LECTURE'), // 'LECTURE', 'PRAYER', 'MEAL', 'WORKSHOP', 'SPORT', 'PLENARY', 'BREAK', 'OTHER'
    description: text("description"),
    isCurrentSession: boolean("isCurrentSession").default(false),
    displayOrder: int("displayOrder").default(0),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: timestamp("updatedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`).$defaultFn(() => new Date()).$onUpdateFn(() => new Date()),
});

// Camp Visitor Management (Day visitors, guest passes, security check-in/out)
export const programmeVisitors = mysqlTable("programme_visitors", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    programmeId: varchar("programmeId", { length: 255 }).notNull().references(() => programmes.id, { onDelete: "cascade" }),
    campZoneId: varchar("campZoneId", { length: 255 }).references(() => programmeCampZones.id, { onDelete: "set null" }),
    visitorName: varchar("visitorName", { length: 255 }).notNull(),
    phoneNumber: varchar("phoneNumber", { length: 50 }).notNull(),
    email: varchar("email", { length: 255 }),
    organization: varchar("organization", { length: 255 }), // Branch / Zone / External
    purpose: varchar("purpose", { length: 255 }).notNull(), // 'VISITING_DELEGATE', 'OFFICIAL_VISIT', 'GUEST_SPEAKER', 'DAY_PARTICIPATION', 'VENDOR_SUPPORT', 'OTHER'
    hostDelegateName: varchar("hostDelegateName", { length: 255 }),
    hostDelegatePhone: varchar("hostDelegatePhone", { length: 50 }),
    tagNumber: varchar("tagNumber", { length: 50 }), // e.g. "VIS-001"
    photoUrl: mediumtext("photoUrl"), // Captured face snapshot (data URL or uploaded image)
    checkInTime: timestamp("checkInTime", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    expectedExitTime: timestamp("expectedExitTime", { mode: "date", fsp: 3 }),
    checkOutTime: timestamp("checkOutTime", { mode: "date", fsp: 3 }),
    overnightApproved: boolean("overnightApproved").default(false),
    overnightReason: text("overnightReason"),
    overnightApprovedBy: varchar("overnightApprovedBy", { length: 255 }),
    status: varchar("status", { length: 50 }).default('CHECKED_IN'), // 'CHECKED_IN', 'CHECKED_OUT', 'EXPECTED'
    securityNotes: text("securityNotes"),
    checkedInBy: varchar("checkedInBy", { length: 255 }),
    checkedOutBy: varchar("checkedOutBy", { length: 255 }),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: timestamp("updatedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`).$defaultFn(() => new Date()).$onUpdateFn(() => new Date()),
});

// Camp Gate Pass / Delegate Exit Permit & Movement Tracker
// Workflow: PENDING_WAKIL -> WAKIL_APPROVED -> ACTIVE (Temporary) / EXITED_FINAL (Permanent) -> RETURNED / RETURNED_LATE
// Rejections: WAKIL_REJECTED, SECURITY_REJECTED, CANCELLED
export const programmeGatePasses = mysqlTable("programme_gate_passes", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    programmeId: varchar("programmeId", { length: 255 }).notNull().references(() => programmes.id, { onDelete: "cascade" }),
    campZoneId: varchar("campZoneId", { length: 255 }).references(() => programmeCampZones.id, { onDelete: "set null" }),
    registrationId: varchar("registrationId", { length: 255 }),
    requestCode: varchar("requestCode", { length: 64 }), // e.g. "EXIT-2026-A1B2C3"
    requesterUserId: varchar("requesterUserId", { length: 255 }),
    delegateName: varchar("delegateName", { length: 255 }).notNull(),
    phoneNumber: varchar("phoneNumber", { length: 50 }).notNull(),
    delegateEmail: varchar("delegateEmail", { length: 255 }),
    state: varchar("state", { length: 255 }),
    localGovernment: varchar("localGovernment", { length: 255 }),
    branch: varchar("branch", { length: 255 }),
    exitType: varchar("exitType", { length: 32 }).default('TEMPORARY'), // 'TEMPORARY' | 'FINAL_EXIT'
    passNumber: varchar("passNumber", { length: 50 }).notNull(), // Updated to permitNumber when issued
    reason: varchar("reason", { length: 255 }).notNull(), // 'MEDICAL', 'OFFICIAL_ASSIGNMENT', 'PERSONAL_EMERGENCY', 'ATM_ERRAND', 'EARLY_DEPARTURE', 'OTHER'
    destination: varchar("destination", { length: 255 }).notNull(),
    requestedExitTime: timestamp("requestedExitTime", { mode: "date", fsp: 3 }),
    exitTime: timestamp("exitTime", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    expectedReturnTime: timestamp("expectedReturnTime", { mode: "date", fsp: 3 }),
    actualReturnTime: timestamp("actualReturnTime", { mode: "date", fsp: 3 }),
    status: varchar("status", { length: 50 }).default('PENDING_WAKIL'), // 'PENDING_WAKIL', 'WAKIL_APPROVED', 'WAKIL_REJECTED', 'ACTIVE', 'EXITED_FINAL', 'RETURNED', 'RETURNED_LATE', 'OVERDUE', 'SECURITY_REJECTED', 'CANCELLED'
    // Stage 1: Local Government Wakil Approval
    wakilApprovedBy: varchar("wakilApprovedBy", { length: 255 }),
    wakilApprovedByUserId: varchar("wakilApprovedByUserId", { length: 255 }),
    wakilApprovedAt: timestamp("wakilApprovedAt", { mode: "date", fsp: 3 }),
    wakilNotes: text("wakilNotes"),
    // Stage 2: Security Unit Exit Permit Issuance
    permitNumber: varchar("permitNumber", { length: 64 }), // e.g. "EP-2026-0001"
    permitIssuedBy: varchar("permitIssuedBy", { length: 255 }),
    permitIssuedByUserId: varchar("permitIssuedByUserId", { length: 255 }),
    permitIssuedAt: timestamp("permitIssuedAt", { mode: "date", fsp: 3 }),
    securityNotes: text("securityNotes"),
    // Legacy & gate tracking fields
    approvedBy: varchar("approvedBy", { length: 255 }),
    securityOfficerExit: varchar("securityOfficerExit", { length: 255 }),
    securityOfficerReturn: varchar("securityOfficerReturn", { length: 255 }),
    // Rejection audit
    rejectionReason: text("rejectionReason"),
    rejectedBy: varchar("rejectedBy", { length: 255 }),
    rejectedAt: timestamp("rejectedAt", { mode: "date", fsp: 3 }),
    notes: text("notes"),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: timestamp("updatedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`).$defaultFn(() => new Date()).$onUpdateFn(() => new Date()),
});

// Camp Vendor & Business Owner Registration (Business / Market stalls & licensing workflow)
export const programmeVendors = mysqlTable("programme_vendors", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    programmeId: varchar("programmeId", { length: 255 }).notNull().references(() => programmes.id, { onDelete: "cascade" }),
    campZoneId: varchar("campZoneId", { length: 255 }).references(() => programmeCampZones.id, { onDelete: "set null" }),
    applicantUserId: varchar("applicantUserId", { length: 255 }),
    applicationCode: varchar("applicationCode", { length: 64 }),
    businessName: varchar("businessName", { length: 255 }).notNull(),
    ownerName: varchar("ownerName", { length: 255 }).notNull(),
    phoneNumber: varchar("phoneNumber", { length: 50 }).notNull(),
    whatsappNumber: varchar("whatsappNumber", { length: 50 }),
    email: varchar("email", { length: 255 }),
    category: varchar("category", { length: 100 }).notNull(), // 'BOOKS_MEDIA', 'CLOTHING_ATTIRE', 'PERFUMERY_OILS', 'FOOD_BEVERAGES', 'ELECTRONICS', 'HEALTH_HERBAL', 'SERVICES', 'OTHER'
    goodsToSell: text("goodsToSell"),
    spaceType: varchar("spaceType", { length: 100 }).default("STANDARD_STALL"),
    description: text("description"),
    acceptedTerms: boolean("acceptedTerms").default(false),
    acceptedIslamicEtiquette: boolean("acceptedIslamicEtiquette").default(false),
    undertakingSignatory: varchar("undertakingSignatory", { length: 255 }),
    undertakingSignedAt: timestamp("undertakingSignedAt", { mode: "date", fsp: 3 }),
    applicationStatus: varchar("applicationStatus", { length: 50 }).default("PENDING_REVIEW"), // 'PENDING_REVIEW', 'APPROVED_AWAITING_PAYMENT', 'PAID_AWAITING_ALLOCATION', 'LICENSED', 'REJECTED'
    assignedOfficerName: varchar("assignedOfficerName", { length: 255 }),
    reviewedBy: varchar("reviewedBy", { length: 255 }),
    reviewedAt: timestamp("reviewedAt", { mode: "date", fsp: 3 }),
    reviewNotes: text("reviewNotes"),
    rejectionReason: text("rejectionReason"),
    stallNumber: varchar("stallNumber", { length: 50 }), // e.g. "STALL-B04"
    feeAmount: decimal("feeAmount", { precision: 10, scale: 2 }).default("0.00"),
    feePaid: decimal("feePaid", { precision: 10, scale: 2 }).default("0.00"),
    paymentStatus: varchar("paymentStatus", { length: 50 }).default('PENDING'), // 'PENDING', 'PAID', 'WAIVED'
    paymentReference: varchar("paymentReference", { length: 255 }),
    paidAt: timestamp("paidAt", { mode: "date", fsp: 3 }),
    allocationCode: varchar("allocationCode", { length: 64 }),
    licenceNumber: varchar("licenceNumber", { length: 64 }),
    licenceIssuedAt: timestamp("licenceIssuedAt", { mode: "date", fsp: 3 }),
    licenceIssuedBy: varchar("licenceIssuedBy", { length: 255 }),
    securityClearance: varchar("securityClearance", { length: 50 }).default('PENDING'), // 'PENDING', 'APPROVED', 'REJECTED'
    registeredBy: varchar("registeredBy", { length: 255 }),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: timestamp("updatedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`).$defaultFn(() => new Date()).$onUpdateFn(() => new Date()),
});

// Camp Departments / Directorates
export const programmeDepartments = mysqlTable("programme_departments", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    programmeId: varchar("programmeId", { length: 255 }).notNull().references(() => programmes.id, { onDelete: "cascade" }),
    campZoneId: varchar("campZoneId", { length: 255 }).references(() => programmeCampZones.id, { onDelete: "set null" }),
    name: varchar("name", { length: 255 }).notNull(),
    code: varchar("code", { length: 50 }).notNull(), // 'DAWAH', 'WELFARE', 'ACCOMMODATION', 'SECURITY', 'MEDICAL', 'LOGISTICS', 'MEDIA_IT', 'FINANCE', 'BAZAAR', 'DISCIPLINE'
    description: text("description"),
    leadOfficerName: varchar("leadOfficerName", { length: 255 }),
    leadOfficerPhone: varchar("leadOfficerPhone", { length: 50 }),
    leadOfficerEmail: varchar("leadOfficerEmail", { length: 255 }),
    kpiCriteria: json("kpiCriteria").$type<Array<{ key: string; label: string; description?: string }>>(),
    displayOrder: int("displayOrder").default(0),
    status: varchar("status", { length: 50 }).default('ACTIVE'), // 'ACTIVE', 'INACTIVE'
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: timestamp("updatedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`).$defaultFn(() => new Date()).$onUpdateFn(() => new Date()),
});

// Departmental KPI Assessment by Delegates / Participants
export const programmeDepartmentAssessments = mysqlTable("programme_department_assessments", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    programmeId: varchar("programmeId", { length: 255 }).notNull().references(() => programmes.id, { onDelete: "cascade" }),
    campZoneId: varchar("campZoneId", { length: 255 }).references(() => programmeCampZones.id, { onDelete: "set null" }),
    departmentId: varchar("departmentId", { length: 255 }).notNull().references(() => programmeDepartments.id, { onDelete: "cascade" }),
    registrationId: varchar("registrationId", { length: 255 }),
    userId: varchar("userId", { length: 255 }).references(() => users.id),
    evaluatorName: varchar("evaluatorName", { length: 255 }),
    overallRating: int("overallRating").notNull(), // 1 to 5
    efficiencyRating: int("efficiencyRating"), // 1 to 5 (Punctuality, readiness, turnaround)
    serviceRating: int("serviceRating"), // 1 to 5 (Quality of deliverable)
    conductRating: int("conductRating"), // 1 to 5 (Courteousness, interpersonal manners)
    impactRating: int("impactRating"), // 1 to 5 (Overall satisfaction)
    kpiScores: json("kpiScores").$type<Record<string, number>>(), // Dynamic per-department KPI scores
    commendation: text("commendation"),
    areasOfImprovement: text("areasOfImprovement"),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
});

// Departmental KPI Committee Review & Finalization
export const programmeDepartmentReviews = mysqlTable("programme_department_reviews", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    programmeId: varchar("programmeId", { length: 255 }).notNull().references(() => programmes.id, { onDelete: "cascade" }),
    campZoneId: varchar("campZoneId", { length: 255 }).references(() => programmeCampZones.id, { onDelete: "set null" }),
    departmentId: varchar("departmentId", { length: 255 }).notNull().references(() => programmeDepartments.id, { onDelete: "cascade" }),
    reviewingCommitteeName: varchar("reviewingCommitteeName", { length: 255 }).notNull(), // e.g. "Central Working Committee"
    reviewerUserId: varchar("reviewerUserId", { length: 255 }).references(() => users.id),
    delegateAverageScore: decimal("delegateAverageScore", { precision: 5, scale: 2 }).default("0.00"),
    committeeScore: decimal("committeeScore", { precision: 5, scale: 2 }).default("0.00"),
    finalWeightedScore: decimal("finalWeightedScore", { precision: 5, scale: 2 }).default("0.00"),
    performanceTier: varchar("performanceTier", { length: 50 }).default('SATISFACTORY'), // 'OUTSTANDING', 'EXCELLENT', 'SATISFACTORY', 'NEEDS_IMPROVEMENT', 'UNACCEPTABLE'
    strengths: text("strengths"),
    weaknesses: text("weaknesses"),
    actionableRecommendations: text("actionableRecommendations"),
    status: varchar("status", { length: 50 }).default('DRAFT'), // 'DRAFT', 'UNDER_REVIEW', 'FINALIZED'
    finalizedAt: timestamp("finalizedAt", { mode: "date", fsp: 3 }),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: timestamp("updatedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`).$defaultFn(() => new Date()).$onUpdateFn(() => new Date()),
});

// Departmental Activity Logs, Minutes & Notes
export const programmeDepartmentActivityLogs = mysqlTable("programme_department_activity_logs", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    programmeId: varchar("programmeId", { length: 255 }).notNull().references(() => programmes.id, { onDelete: "cascade" }),
    campZoneId: varchar("campZoneId", { length: 255 }).references(() => programmeCampZones.id, { onDelete: "set null" }),
    departmentId: varchar("departmentId", { length: 255 }).notNull().references(() => programmeDepartments.id, { onDelete: "cascade" }),
    activityDate: timestamp("activityDate", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    title: varchar("title", { length: 255 }).notNull(),
    activityType: varchar("activityType", { length: 50 }).default('DAILY_LOG'), // 'MEETING_MINUTES', 'INCIDENT_REPORT', 'DAILY_LOG', 'HANDOVER_NOTE', 'RESOURCE_REQUEST'
    officerInCharge: varchar("officerInCharge", { length: 255 }),
    summary: text("summary").notNull(),
    actionItems: text("actionItems"),
    challengesEncountered: text("challengesEncountered"),
    attachmentsUrl: varchar("attachmentsUrl", { length: 500 }),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: timestamp("updatedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`).$defaultFn(() => new Date()).$onUpdateFn(() => new Date()),
});

// Structured End-of-Edition Departmental Activity & Handover Reports (per Zone × Department)
export const programmeDepartmentReports = mysqlTable("programme_department_reports", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    programmeId: varchar("programmeId", { length: 255 }).notNull().references(() => programmes.id, { onDelete: "cascade" }),
    campZoneId: varchar("campZoneId", { length: 255 }).references(() => programmeCampZones.id, { onDelete: "set null" }),
    departmentId: varchar("departmentId", { length: 255 }).notNull().references(() => programmeDepartments.id, { onDelete: "cascade" }),
    status: varchar("status", { length: 40 }).notNull().default("DRAFT"), // 'DRAFT' | 'SUBMITTED' | 'NEEDS_REVISION' | 'APPROVED'
    executiveSummary: text("executiveSummary").notNull(),
    activitiesExecutedJson: json("activitiesExecutedJson").$type<Array<{
        title: string
        dateOrDay?: string
        outcome: string
        reachCount?: number
    }>>(),
    achievements: text("achievements"),
    challengesJson: json("challengesJson").$type<Array<{
        category: string
        issue: string
        rootCause?: string
        severity: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL"
        mitigationTaken?: string
    }>>(),
    nextEditionRecommendationsJson: json("nextEditionRecommendationsJson").$type<Array<{
        action: string
        priority: "MUST_DO" | "SHOULD_DO" | "NICE_TO_HAVE"
        timeline: "PRE_CAMP" | "DURING_CAMP" | "POST_CAMP"
        ownerRole?: string
    }>>(),
    resourceMetricsJson: json("resourceMetricsJson").$type<{
        volunteersCount?: number
        budgetAllocated?: number
        amountSpent?: number
        beneficiariesReached?: number
    }>(),
    attachmentsJson: json("attachmentsJson").$type<Array<{ label: string; url: string }>>(),
    submittedByUserId: varchar("submittedByUserId", { length: 255 }).references(() => users.id, { onDelete: "set null" }),
    submittedByName: varchar("submittedByName", { length: 255 }),
    submittedByPhone: varchar("submittedByPhone", { length: 50 }),
    submittedAt: timestamp("submittedAt", { mode: "date", fsp: 3 }),
    reviewedByUserId: varchar("reviewedByUserId", { length: 255 }).references(() => users.id, { onDelete: "set null" }),
    reviewedByName: varchar("reviewedByName", { length: 255 }),
    reviewedAt: timestamp("reviewedAt", { mode: "date", fsp: 3 }),
    reviewFeedback: text("reviewFeedback"),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: timestamp("updatedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`).$defaultFn(() => new Date()).$onUpdateFn(() => new Date()),
}, (t) => ({
    progIdx: index("idx_dept_rep_prog").on(t.programmeId),
    zoneIdx: index("idx_dept_rep_zone").on(t.campZoneId),
    deptIdx: index("idx_dept_rep_dept").on(t.departmentId),
}));

// Zonal Master Collation & Next-Edition Improvement Dossier (per Zone)
export const programmeZoneReportCollations = mysqlTable("programme_zone_report_collations", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    programmeId: varchar("programmeId", { length: 255 }).notNull().references(() => programmes.id, { onDelete: "cascade" }),
    campZoneId: varchar("campZoneId", { length: 255 }).references(() => programmeCampZones.id, { onDelete: "set null" }),
    status: varchar("status", { length: 40 }).notNull().default("IN_PROGRESS"), // 'IN_PROGRESS' | 'COLLATED' | 'PUBLISHED'
    zonalOverview: text("zonalOverview"),
    keyHighlights: text("keyHighlights"),
    crossDepartmentalBottlenecks: text("crossDepartmentalBottlenecks"),
    nextEditionRoadmap: text("nextEditionRoadmap"),
    collatedByUserId: varchar("collatedByUserId", { length: 255 }).references(() => users.id, { onDelete: "set null" }),
    collatedByName: varchar("collatedByName", { length: 255 }),
    collatedAt: timestamp("collatedAt", { mode: "date", fsp: 3 }),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: timestamp("updatedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`).$defaultFn(() => new Date()).$onUpdateFn(() => new Date()),
}, (t) => ({
    progIdx: index("idx_zone_col_prog").on(t.programmeId),
    zoneIdx: index("idx_zone_col_zone").on(t.campZoneId),
}));

// Broadcast Notices & Information Dissemination Window (Item 7)
export const programmeAnnouncements = mysqlTable("programme_announcements", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    programmeId: varchar("programmeId", { length: 255 }).notNull().references(() => programmes.id, { onDelete: "cascade" }),
    campZoneId: varchar("campZoneId", { length: 255 }).references(() => programmeCampZones.id, { onDelete: "set null" }),
    title: varchar("title", { length: 255 }).notNull(),
    content: text("content").notNull(),
    category: varchar("category", { length: 50 }).default('GENERAL'), // 'GENERAL', 'URGENT_DIRECTIVE', 'PRAYER_SPIRITUAL', 'LOGISTICS_WELFARE', 'LOST_AND_FOUND', 'HEALTH_SAFETY'
    priority: varchar("priority", { length: 50 }).default('NORMAL'), // 'NORMAL', 'HIGH', 'CRITICAL'
    targetAudience: varchar("targetAudience", { length: 100 }).default('ALL_DELEGATES'),
    attachmentUrl: varchar("attachmentUrl", { length: 500 }),
    authorName: varchar("authorName", { length: 255 }),
    isPinned: boolean("isPinned").default(false),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: timestamp("updatedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`).$defaultFn(() => new Date()).$onUpdateFn(() => new Date()),
});

// Departmental & Zonal Officer Interaction Channels (Item 9)
export const programmeChannelMessages = mysqlTable("programme_channel_messages", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    programmeId: varchar("programmeId", { length: 255 }).notNull().references(() => programmes.id, { onDelete: "cascade" }),
    campZoneId: varchar("campZoneId", { length: 255 }).references(() => programmeCampZones.id, { onDelete: "set null" }),
    channelType: varchar("channelType", { length: 50 }).notNull(), // 'COMMAND', 'DEPARTMENT', 'ZONE'
    channelKey: varchar("channelKey", { length: 100 }).notNull(),
    channelLabel: varchar("channelLabel", { length: 255 }).notNull(),
    senderId: varchar("senderId", { length: 255 }),
    senderName: varchar("senderName", { length: 255 }).notNull(),
    senderRole: varchar("senderRole", { length: 100 }),
    content: text("content").notNull(),
    isPinned: boolean("isPinned").default(false),
    attachmentUrl: varchar("attachmentUrl", { length: 500 }),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
});

// Virtual Participants Hub (Item 10)
export const programmeVirtualConfigs = mysqlTable("programme_virtual_configs", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    programmeId: varchar("programmeId", { length: 255 }).notNull().references(() => programmes.id, { onDelete: "cascade" }),
    campZoneId: varchar("campZoneId", { length: 255 }).references(() => programmeCampZones.id, { onDelete: "set null" }),
    streamStatus: varchar("streamStatus", { length: 50 }).default('LIVE'), // 'LIVE', 'STARTING_SOON', 'BREAK', 'OFFLINE'
    videoStreamUrl: varchar("videoStreamUrl", { length: 500 }),
    audioStreamUrl: varchar("audioStreamUrl", { length: 500 }),
    zoomOrMeetUrl: varchar("zoomOrMeetUrl", { length: 500 }),
    currentSessionTitle: varchar("currentSessionTitle", { length: 255 }),
    currentSpeaker: varchar("currentSpeaker", { length: 255 }),
    welcomeNote: text("welcomeNote"),
    updatedAt: timestamp("updatedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`).$defaultFn(() => new Date()).$onUpdateFn(() => new Date()),
});

export const programmeVirtualCheckins = mysqlTable("programme_virtual_checkins", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    programmeId: varchar("programmeId", { length: 255 }).notNull().references(() => programmes.id, { onDelete: "cascade" }),
    campZoneId: varchar("campZoneId", { length: 255 }).references(() => programmeCampZones.id, { onDelete: "set null" }),
    registrationId: varchar("registrationId", { length: 255 }),
    delegateName: varchar("delegateName", { length: 255 }).notNull(),
    emailOrPhone: varchar("emailOrPhone", { length: 255 }),
    stateOrBranch: varchar("stateOrBranch", { length: 255 }),
    sessionTitle: varchar("sessionTitle", { length: 255 }).notNull(),
    dayNumber: int("dayNumber").default(1),
    checkedInAt: timestamp("checkedInAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
});

export const programmeVirtualQuestions = mysqlTable("programme_virtual_questions", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    programmeId: varchar("programmeId", { length: 255 }).notNull().references(() => programmes.id, { onDelete: "cascade" }),
    campZoneId: varchar("campZoneId", { length: 255 }).references(() => programmeCampZones.id, { onDelete: "set null" }),
    sessionTitle: varchar("sessionTitle", { length: 255 }),
    askerName: varchar("askerName", { length: 255 }).notNull(),
    stateOrBranch: varchar("stateOrBranch", { length: 255 }),
    question: text("question").notNull(),
    status: varchar("status", { length: 50 }).default('PENDING'), // 'PENDING', 'ANSWERED_LIVE', 'ANSWERED_TEXT', 'DISMISSED'
    answerText: text("answerText"),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
});

// Finance Budgets
export const financeBudgets = mysqlTable("finance_budgets", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    organizationId: varchar("organizationId", { length: 255 }).notNull().references(() => organizations.id),
    year: int("year").notNull(),
    title: varchar("title", { length: 255 }).notNull(),
    totalAmount: decimal("totalAmount", { precision: 15, scale: 2 }).notNull().default("0.00"),
    status: budgetStatusEnum.default('DRAFT'),
    createdBy: varchar("createdBy", { length: 255 }).notNull().references(() => users.id),
    approvedBy: varchar("approvedBy", { length: 255 }).references(() => users.id),
    approvedAt: timestamp("approvedAt", { mode: "date", fsp: 3 }),
    comments: text("comments"),
    programmeId: varchar("programmeId", { length: 255 }),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: timestamp("updatedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`).$defaultFn(() => new Date()).$onUpdateFn(() => new Date()),
});

// Finance Budget Items
export const financeBudgetItems = mysqlTable("finance_budget_items", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    budgetId: varchar("budgetId", { length: 255 }).notNull().references(() => financeBudgets.id, { onDelete: "cascade" }),
    category: varchar("category", { length: 255 }).notNull(),
    description: varchar("description", { length: 500 }).notNull(),
    amount: decimal("amount", { precision: 15, scale: 2 }).notNull(),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
});

// Finance Fund Requests
export const financeFundRequests = mysqlTable("finance_fund_requests", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    organizationId: varchar("organizationId", { length: 255 }).notNull().references(() => organizations.id),
    requesterId: varchar("requesterId", { length: 255 }).notNull().references(() => users.id),
    title: varchar("title", { length: 255 }).notNull(),
    description: text("description").notNull(),
    amount: decimal("amount", { precision: 15, scale: 2 }).notNull(),
    status: requestStatusEnum.default('PENDING'),

    // Approval Flow
    recommendedBy: varchar("recommendedBy", { length: 255 }).references(() => users.id), // Finance Officer
    recommendedAt: timestamp("recommendedAt", { mode: "date", fsp: 3 }),
    approvedBy: varchar("approvedBy", { length: 255 }).references(() => users.id), // Head
    approvedAt: timestamp("approvedAt", { mode: "date", fsp: 3 }),
    disbursedBy: varchar("disbursedBy", { length: 255 }).references(() => users.id), // Finance Officer releases funds
    disbursedAt: timestamp("disbursedAt", { mode: "date", fsp: 3 }),

    rejectionReason: text("rejectionReason"),
    evidenceUrl: varchar("evidenceUrl", { length: 500 }), // Receipt/Invoice
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: timestamp("updatedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`).$defaultFn(() => new Date()).$onUpdateFn(() => new Date()),
});

// Finance Transactions (Ledger)
export const financeTransactions = mysqlTable("finance_transactions", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    organizationId: varchar("organizationId", { length: 255 }).notNull().references(() => organizations.id),
    type: transactionTypeEnum.notNull(), // INFLOW or OUTFLOW
    amount: decimal("amount", { precision: 15, scale: 2 }).notNull(),
    category: varchar("category", { length: 255 }).notNull(),
    description: varchar("description", { length: 500 }).notNull(),

    // Audit
    performedBy: varchar("performedBy", { length: 255 }).notNull().references(() => users.id),
    date: timestamp("date", { mode: "date", fsp: 3 }).notNull().default(sql`CURRENT_TIMESTAMP(3)`),

    // Link to request if OUTFLOW
    relatedRequestId: varchar("relatedRequestId", { length: 255 }).references(() => financeFundRequests.id),

    metadata: json("metadata"), // Bank details, transaction ref etc.
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
});

// Relations for Finance
export const financeBudgetsRelations = relations(financeBudgets, ({ one, many }) => ({
    organization: one(organizations, {
        fields: [financeBudgets.organizationId],
        references: [organizations.id],
    }),
    creator: one(users, {
        fields: [financeBudgets.createdBy],
        references: [users.id],
    }),
    approver: one(users, {
        fields: [financeBudgets.approvedBy],
        references: [users.id],
    }),
    items: many(financeBudgetItems),
}));

export const financeBudgetItemsRelations = relations(financeBudgetItems, ({ one }) => ({
    budget: one(financeBudgets, {
        fields: [financeBudgetItems.budgetId],
        references: [financeBudgets.id],
    }),
}));

export const financeFundRequestsRelations = relations(financeFundRequests, ({ one, many }) => ({
    organization: one(organizations, {
        fields: [financeFundRequests.organizationId],
        references: [organizations.id],
    }),
    requester: one(users, {
        fields: [financeFundRequests.requesterId],
        references: [users.id],
    }),
    transaction: one(financeTransactions, {
        fields: [financeFundRequests.id],
        references: [financeTransactions.relatedRequestId],
    }),
    approverUser: one(users, {
        fields: [financeFundRequests.approvedBy],
        references: [users.id],
    }),
}));

export const financeTransactionsRelations = relations(financeTransactions, ({ one }) => ({
    organization: one(organizations, {
        fields: [financeTransactions.organizationId],
        references: [organizations.id],
    }),
    performer: one(users, {
        fields: [financeTransactions.performedBy],
        references: [users.id],
    }),
    request: one(financeFundRequests, {
        fields: [financeTransactions.relatedRequestId],
        references: [financeFundRequests.id],
    }),
}));

// Asset Tables
export const assets = mysqlTable("assets", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    organizationId: varchar("organizationId", { length: 255 }).notNull().references(() => organizations.id),
    name: varchar("name", { length: 255 }).notNull(),
    description: text("description"),
    serialNumber: varchar("serialNumber", { length: 255 }),
    category: assetCategoryEnum.notNull(),
    condition: assetConditionEnum.default('GOOD'),
    status: assetStatusEnum.default('ACTIVE'),

    purchaseDate: timestamp("purchaseDate", { mode: "date", fsp: 3 }),
    purchasePrice: decimal("purchasePrice", { precision: 15, scale: 2 }).default("0.00"),
    currentValue: decimal("currentValue", { precision: 15, scale: 2 }).default("0.00"),

    location: text("location"),
    custodianId: varchar("custodianId", { length: 255 }).references(() => users.id), // User responsible

    // Metadata
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: timestamp("updatedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`).$defaultFn(() => new Date()).$onUpdateFn(() => new Date()),
});

export const assetMaintenanceLogs = mysqlTable("asset_maintenance_logs", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    assetId: varchar("assetId", { length: 255 }).notNull().references(() => assets.id, { onDelete: "cascade" }),
    type: maintenanceTypeEnum.notNull(),
    description: text("description").notNull(),
    cost: decimal("cost", { precision: 15, scale: 2 }).default("0.00"),
    date: timestamp("date", { mode: "date", fsp: 3 }).notNull(),
    performedBy: varchar("performedBy", { length: 255 }), // Name of technician/company
    nextServiceDate: timestamp("nextServiceDate", { mode: "date", fsp: 3 }),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
});

// Asset Relations
export const assetsRelations = relations(assets, ({ one, many }) => ({
    organization: one(organizations, {
        fields: [assets.organizationId],
        references: [organizations.id],
    }),
    custodian: one(users, {
        fields: [assets.custodianId],
        references: [users.id],
    }),
    maintenanceLogs: many(assetMaintenanceLogs),
}));

export const assetMaintenanceLogsRelations = relations(assetMaintenanceLogs, ({ one }) => ({
    asset: one(assets, {
        fields: [assetMaintenanceLogs.assetId],
        references: [assets.id],
    }),
}));

// Burial Management Tables
export const burialRequests = mysqlTable("burial_requests", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    userId: varchar("userId", { length: 255 }).notNull().references(() => users.id, { onDelete: "cascade" }),

    deceasedName: varchar("deceasedName", { length: 255 }).notNull(),
    relationship: varchar("relationship", { length: 255 }).notNull(),
    causeOfDeath: varchar("causeOfDeath", { length: 255 }).notNull(),
    dateOfDeath: timestamp("dateOfDeath", { mode: "date", fsp: 3 }).notNull(),
    placeOfDeath: varchar("placeOfDeath", { length: 255 }).notNull(),

    // Demographic fields
    age: int("age").notNull().default(0),
    sex: sexEnum.notNull().default('MALE'),
    maritalStatus: maritalStatusEnum,
    educationalAttainment: educationalAttainmentEnum,
    occupation: varchar("occupation", { length: 255 }),
    stateOfOrigin: varchar("stateOfOrigin", { length: 255 }).notNull().default(''),
    lgaOfOrigin: varchar("lgaOfOrigin", { length: 255 }),
    proposedBurialDate: timestamp("proposedBurialDate", { mode: "date", fsp: 3 }),
    burialLocation: varchar("burialLocation", { length: 255 }),

    contactPhone: varchar("contactPhone", { length: 255 }).notNull(),
    contactEmail: varchar("contactEmail", { length: 255 }).notNull(),

    status: burialRequestStatusEnum.default('PENDING'),
    rejectionReason: text("rejectionReason"),
    amount: decimal("amount", { precision: 10, scale: 2 }).default("10000.00"),
    paymentId: varchar("paymentId", { length: 255 }).references(() => payments.id), // One-to-one


    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: timestamp("updatedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`).$defaultFn(() => new Date()).$onUpdateFn(() => new Date()),
}, (request) => ({
    uniquePayment: uniqueIndex("burial_requests_payment_unique").on(request.paymentId)
}));

export const burialCertificates = mysqlTable("burial_certificates", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    burialRequestId: varchar("burialRequestId", { length: 255 }).notNull().references(() => burialRequests.id, { onDelete: "cascade" }),

    certificateNumber: varchar("certificateNumber", { length: 255 }).notNull(),
    issuedAt: timestamp("issuedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    issuedBy: varchar("issuedBy", { length: 255 }), // Admin ID

    pdfUrl: varchar("pdfUrl", { length: 500 }),

    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: timestamp("updatedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`).$defaultFn(() => new Date()).$onUpdateFn(() => new Date()),
}, (cert) => ({
    uniqueBurialRequest: uniqueIndex("burial_certificates_request_unique").on(cert.burialRequestId),
    uniqueCertNumber: uniqueIndex("burial_certificates_number_unique").on(cert.certificateNumber)
}));

// Burial Relations
export const burialRequestsRelations = relations(burialRequests, ({ one, many }) => ({
    user: one(users, {
        fields: [burialRequests.userId],
        references: [users.id],
    }),
    payment: one(payments, {
        fields: [burialRequests.paymentId],
        references: [payments.id],
    }),
    certificate: one(burialCertificates, {
        fields: [burialRequests.id],
        references: [burialCertificates.burialRequestId],
    }),
}));

export const burialCertificatesRelations = relations(burialCertificates, ({ one }) => ({
    burialRequest: one(burialRequests, {
        fields: [burialCertificates.burialRequestId],
        references: [burialRequests.id],
    }),
}));

export const pagesRelations = relations(pages, ({ one }) => ({
    organization: one(organizations, {
        fields: [pages.organizationId],
        references: [organizations.id],
    }),
}));

export const navigationItemsRelations = relations(navigationItems, ({ one, many }) => ({
    organization: one(organizations, {
        fields: [navigationItems.organizationId],
        references: [organizations.id],
    }),
    parent: one(navigationItems, {
        fields: [navigationItems.parentId],
        references: [navigationItems.id],
        relationName: "NavHierarchy",
    }),
    children: many(navigationItems, {
        relationName: "NavHierarchy",
    }),
}));

// Promotion Plans
export const promotionPlans = mysqlTable("promotion_plans", {
    id: varchar("id", { length: 191 }).primaryKey().$defaultFn(() => uuidv4()),
    name: varchar("name", { length: 191 }).notNull(), // e.g. "1 Week"
    durationDays: int("durationDays").notNull(),
    amount: decimal("amount", { precision: 15, scale: 2 }).notNull(),
    description: text("description"),
    isActive: boolean("isActive").default(true),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: timestamp("updatedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`).$defaultFn(() => new Date()).$onUpdateFn(() => new Date()),
});

// Promotions
export const promotions = mysqlTable("promotions", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    userId: varchar("userId", { length: 255 }).notNull().references(() => users.id, { onDelete: "cascade" }),
    planId: varchar("planId", { length: 255 }).notNull().references(() => promotionPlans.id),

    title: varchar("title", { length: 255 }).notNull(),
    imageUrl: varchar("imageUrl", { length: 500 }).notNull(),
    link: varchar("link", { length: 500 }), // Optional redirect link

    status: mysqlEnum('status', ['PENDING', 'APPROVED', 'REJECTED', 'ACTIVE', 'EXPIRED']).default('PENDING'),
    paymentStatus: mysqlEnum('paymentStatus', ['PENDING', 'SUCCESS', 'FAILED', 'CANCELLED', 'REFUNDED']).default('PENDING'),
    amount: decimal("amount", { precision: 15, scale: 2 }).notNull(), // Recorded at time of request

    startDate: timestamp("startDate", { mode: "date", fsp: 3 }),
    endDate: timestamp("endDate", { mode: "date", fsp: 3 }),

    approvedBy: varchar("approvedBy", { length: 255 }).references(() => users.id),
    approvedAt: timestamp("approvedAt", { mode: "date", fsp: 3 }),
    rejectionReason: text("rejectionReason"),

    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: timestamp("updatedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`).$defaultFn(() => new Date()).$onUpdateFn(() => new Date()),
});

// Promotion Relations
export const promotionPlansRelations = relations(promotionPlans, ({ many }) => ({
    promotions: many(promotions),
}));

export const promotionsRelations = relations(promotions, ({ one }) => ({
    user: one(users, {
        fields: [promotions.userId],
        references: [users.id],
    }),
    plan: one(promotionPlans, {
        fields: [promotions.planId],
        references: [promotionPlans.id],
    }),
    approver: one(users, {
        fields: [promotions.approvedBy],
        references: [users.id],
    }),
}));
// Fee Payment Module
export const fees = mysqlTable("fees", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    organizationId: varchar("organizationId", { length: 255 }).notNull().references(() => organizations.id, { onDelete: "cascade" }),
    title: varchar("title", { length: 255 }).notNull(),
    description: text("description"),
    amount: decimal("amount", { precision: 10, scale: 2 }).notNull(),
    targetType: feeTargetEnum.notNull(),
    dueDate: timestamp("dueDate", { mode: "date", fsp: 3 }),
    isActive: boolean("isActive").default(true),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: timestamp("updatedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`).$defaultFn(() => new Date()).$onUpdateFn(() => new Date()),
});

export const feeAssignments = mysqlTable("fee_assignments", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    feeId: varchar("feeId", { length: 255 }).notNull().references(() => fees.id, { onDelete: "cascade" }),
    userId: varchar("userId", { length: 255 }).notNull().references(() => users.id, { onDelete: "cascade" }),
    status: mysqlEnum('status', ['PENDING', 'PAID']).default('PENDING'),
    amountPaid: decimal("amountPaid", { precision: 10, scale: 2 }).default("0.00"),
    paidAt: timestamp("paidAt", { mode: "date", fsp: 3 }),
    paymentId: varchar("paymentId", { length: 255 }).references(() => payments.id, { onDelete: "set null" }),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
});

export const feesRelations = relations(fees, ({ one, many }) => ({
    organization: one(organizations, {
        fields: [fees.organizationId],
        references: [organizations.id],
    }),
    assignments: many(feeAssignments),
}));

export const feeAssignmentsRelations = relations(feeAssignments, ({ one }) => ({
    fee: one(fees, {
        fields: [feeAssignments.feeId],
        references: [fees.id],
    }),
    user: one(users, {
        fields: [feeAssignments.userId],
        references: [users.id],
    }),
    payment: one(payments, {
        fields: [feeAssignments.paymentId],
        references: [payments.id],
    }),
}));

// Special Programmes Module
export const specialProgrammes = mysqlTable("special_programmes", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    organizationId: varchar("organizationId", { length: 255 }).notNull().references(() => organizations.id, { onDelete: "cascade" }),
    category: specialProgrammeCategoryEnum.notNull(),
    title: varchar("title", { length: 255 }).notNull(),
    description: text("description"),
    summary: text("summary"),
    year: int("year").notNull(),
    date: timestamp("date", { mode: "date", fsp: 3 }),
    imageUrl: varchar("imageUrl", { length: 500 }),
    isPublished: boolean("isPublished").default(true),
    createdBy: varchar("createdBy", { length: 255 }).notNull().references(() => users.id),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: timestamp("updatedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`).$defaultFn(() => new Date()).$onUpdateFn(() => new Date()),
});

export const specialProgrammeFiles = mysqlTable("special_programme_files", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    programmeId: varchar("programmeId", { length: 255 }).notNull().references(() => specialProgrammes.id, { onDelete: "cascade" }),
    title: varchar("title", { length: 255 }).notNull(),
    url: varchar("url", { length: 500 }).notNull(),
    type: specialProgrammeFileTypeEnum.notNull(),
    order: int("order").default(0),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
});

export const specialProgrammesRelations = relations(specialProgrammes, ({ one, many }) => ({
    organization: one(organizations, {
        fields: [specialProgrammes.organizationId],
        references: [organizations.id],
    }),
    creator: one(users, {
        fields: [specialProgrammes.createdBy],
        references: [users.id],
    }),
    files: many(specialProgrammeFiles),
}));

export const specialProgrammeFilesRelations = relations(specialProgrammeFiles, ({ one }) => ({
    programme: one(specialProgrammes, {
        fields: [specialProgrammeFiles.programmeId],
        references: [specialProgrammes.id],
    }),
}));

// Reports
export const reports = mysqlTable("reports", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    organizationId: varchar("organizationId", { length: 255 }).notNull().references(() => organizations.id, { onDelete: "cascade" }),
    userId: varchar("userId", { length: 255 }).notNull().references(() => users.id),
    officeId: varchar("officeId", { length: 255 }).references(() => offices.id),

    type: reportTypeEnum.notNull(),
    status: reportStatusEnum.default('DRAFT'),

    title: varchar("title", { length: 255 }).notNull(),
    period: varchar("period", { length: 255 }).notNull(), // e.g. "2024-01", "2024-Q1", "2024"
    content: json("content").notNull(),

    approvedBy: varchar("approvedBy", { length: 255 }).references(() => users.id),
    approvedAt: timestamp("approvedAt", { mode: "date", fsp: 3 }),

    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: timestamp("updatedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`).$defaultFn(() => new Date()).$onUpdateFn(() => new Date()),
});

// Relations for Offices and Reports
export const officesRelations = relations(offices, ({ one, many }) => ({
    organization: one(organizations, {
        fields: [offices.organizationId],
        references: [organizations.id],
    }),
    programmes: many(programmes),
    reports: many(reports),
}));

export const reportsRelations = relations(reports, ({ one }) => ({
    organization: one(organizations, {
        fields: [reports.organizationId],
        references: [organizations.id],
    }),
    user: one(users, {
        fields: [reports.userId],
        references: [users.id],
    }),
    office: one(offices, {
        fields: [reports.officeId],
        references: [offices.id],
    }),
    approver: one(users, {
        fields: [reports.approvedBy],
        references: [users.id],
    }),
}));

export const programmesRelationsUpdate = relations(programmes, ({ one, many }) => ({
    organizingOffice: one(offices, {
        fields: [programmes.organizingOfficeId],
        references: [offices.id],
    }),
    materials: many(programmeMaterials),
    earlyBirdTiers: many(programmeEarlyBirdTiers),
}));

export const programmeMaterialsRelations = relations(programmeMaterials, ({ one }) => ({
    programme: one(programmes, {
        fields: [programmeMaterials.programmeId],
        references: [programmes.id],
    }),
    uploader: one(users, {
        fields: [programmeMaterials.uploadedBy],
        references: [users.id],
    }),
}));

// ============================================================
// RELATIONS for tables that were missing them
// ============================================================


export const meetingsRelations = relations(meetings, ({ one, many }) => ({
    organization: one(organizations, { fields: [meetings.organizationId], references: [organizations.id] }),
    creator: one(users, { fields: [meetings.createdBy], references: [users.id] }),
    attendances: many(meetingAttendances),
    docs: many(meetingDocs),
    guests: many(meetingGuestAttendances),
}));

export const meetingAttendancesRelations = relations(meetingAttendances, ({ one }) => ({
    meeting: one(meetings, { fields: [meetingAttendances.meetingId], references: [meetings.id] }),
    user: one(users, { fields: [meetingAttendances.userId], references: [users.id] }),
}));

// Anonymous guest joins via share link (no user account) — headcount log
export const meetingGuestAttendances = mysqlTable("meeting_guest_attendances", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    meetingId: varchar("meetingId", { length: 255 }).notNull().references(() => meetings.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 255 }).notNull(),
    joinedAt: timestamp("joinedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
}, (t) => ({
    meetingIdx: index("meeting_guest_attendance_meeting_idx").on(t.meetingId),
}));

export const meetingGuestAttendancesRelations = relations(meetingGuestAttendances, ({ one }) => ({
    meeting: one(meetings, { fields: [meetingGuestAttendances.meetingId], references: [meetings.id] }),
}));

export const meetingDocsRelations = relations(meetingDocs, ({ one }) => ({
    meeting: one(meetings, { fields: [meetingDocs.meetingId], references: [meetings.id] }),
    user: one(users, { fields: [meetingDocs.userId], references: [users.id] }),
}));

export const galleriesRelationsNew = relations(galleries, ({ one, many }) => ({
    organization: one(organizations, { fields: [galleries.organizationId], references: [organizations.id] }),
    images: many(galleryImages),
}));

export const galleryImagesRelationsNew = relations(galleryImages, ({ one }) => ({
    gallery: one(galleries, { fields: [galleryImages.galleryId], references: [galleries.id] }),
}));

// ─── Organs ────────────────────────────────────────────────────────────────────
// Represents TMC institutional organs/subsidiaries (e.g. Al-Barakah, ZSF, etc.)
export const organs = mysqlTable("organs", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    name: varchar("name", { length: 255 }).notNull(),
    description: text("description"),
    websiteUrl: varchar("websiteUrl", { length: 500 }),
    logoUrl: varchar("logoUrl", { length: 500 }),
    category: varchar("category", { length: 100 }),
    order: int("order").default(0),
    isActive: boolean("isActive").default(true),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: timestamp("updatedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`).$defaultFn(() => new Date()).$onUpdateFn(() => new Date()),
});

// ─── TMC Programmes ───────────────────────────────────────────────────────────
// Evergreen institutional programme definitions (not dated events)
export const tmcProgrammes = mysqlTable("tmc_programmes", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    title: varchar("title", { length: 255 }).notNull(),
    description: text("description"),
    iconName: varchar("iconName", { length: 100 }),   // lucide icon name
    category: varchar("category", { length: 100 }),   // Spiritual, Social, Health, Economic, Humanitarian
    order: int("order").default(0),
    isActive: boolean("isActive").default(true),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: timestamp("updatedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`).$defaultFn(() => new Date()).$onUpdateFn(() => new Date()),
});

export const meetingGroupsRelations = relations(meetingGroups, ({ one, many }) => ({
    organization: one(organizations, { fields: [meetingGroups.organizationId], references: [organizations.id] }),
    members: many(meetingGroupMembers),
}));

export const meetingGroupMembersRelations = relations(meetingGroupMembers, ({ one }) => ({
    group: one(meetingGroups, { fields: [meetingGroupMembers.groupId], references: [meetingGroups.id] }),
    user: one(users, { fields: [meetingGroupMembers.userId], references: [users.id] }),
}));

// ─── Competitions & Dynamic Questionnaires ──────────────────────────────────────
export const competitionStatusEnum = mysqlEnum('status', ['DRAFT', 'ACTIVE', 'CLOSED', 'COMPLETED']);

export const competitions = mysqlTable("competitions", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    organizationId: varchar("organizationId", { length: 255 }).references(() => organizations.id, { onDelete: "cascade" }),
    title: varchar("title", { length: 255 }).notNull(),
    description: text("description"),
    year: int("year").notNull(),
    startDate: timestamp("startDate", { mode: "date", fsp: 3 }).notNull(),
    endDate: timestamp("endDate", { mode: "date", fsp: 3 }).notNull(),
    status: competitionStatusEnum.default('ACTIVE'),
    fields: json("fields").notNull(), // Form schema
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: timestamp("updatedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`).$defaultFn(() => new Date()).$onUpdateFn(() => new Date()),
});

export const competitionSubmissions = mysqlTable("competition_submissions", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    competitionId: varchar("competitionId", { length: 255 }).notNull().references(() => competitions.id, { onDelete: "cascade" }),
    userId: varchar("userId", { length: 255 }).references(() => users.id, { onDelete: "set null" }),
    data: json("data").notNull(), // Form responses
    status: varchar("status", { length: 50 }).default("SUBMITTED"),
    submittedAt: timestamp("submittedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: timestamp("updatedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`).$defaultFn(() => new Date()).$onUpdateFn(() => new Date()),
});

export const competitionsRelations = relations(competitions, ({ one, many }) => ({
    organization: one(organizations, {
        fields: [competitions.organizationId],
        references: [organizations.id],
    }),
    submissions: many(competitionSubmissions),
}));

export const competitionSubmissionsRelations = relations(competitionSubmissions, ({ one }) => ({
    competition: one(competitions, {
        fields: [competitionSubmissions.competitionId],
        references: [competitions.id],
    }),
    user: one(users, {
        fields: [competitionSubmissions.userId],
        references: [users.id],
    }),
}));
export const programmeMessages = mysqlTable("programme_messages", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    programmeId: varchar("programmeId", { length: 255 }).notNull().references(() => programmes.id, { onDelete: "cascade" }),
    userId: varchar("userId", { length: 255 }).notNull().references(() => users.id, { onDelete: "cascade" }),
    content: text("content").notNull(),
    isAnnouncement: boolean("isAnnouncement").default(false),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
});

export const programmeMessagesRelations = relations(programmeMessages, ({ one }) => ({
    programme: one(programmes, {
        fields: [programmeMessages.programmeId],
        references: [programmes.id],
    }),
    user: one(users, {
        fields: [programmeMessages.userId],
        references: [users.id],
    }),
}));

export const wallets = mysqlTable("wallets", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    userId: varchar("userId", { length: 255 }).notNull().references(() => users.id, { onDelete: "cascade" }),
    balance: decimal("balance", { precision: 15, scale: 2 }).default("0.00").notNull(),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: timestamp("updatedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
});

export const walletsRelations = relations(wallets, ({ one, many }) => ({
    user: one(users, {
        fields: [wallets.userId],
        references: [users.id],
    }),
    transactions: many(walletTransactions),
}));

export const walletTransactions = mysqlTable("wallet_transactions", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    walletId: varchar("walletId", { length: 255 }).notNull().references(() => wallets.id, { onDelete: "cascade" }),
    type: varchar("type", { length: 50 }).notNull(), // 'CREDIT' | 'DEBIT'
    amount: decimal("amount", { precision: 15, scale: 2 }).notNull(),
    description: varchar("description", { length: 255 }),
    reference: varchar("reference", { length: 255 }),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
});

export const walletTransactionsRelations = relations(walletTransactions, ({ one }) => ({
    wallet: one(wallets, {
        fields: [walletTransactions.walletId],
        references: [wallets.id],
    }),
}));

export const constitutions = mysqlTable("constitutions", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    title: varchar("title", { length: 255 }).notNull(),
    content: text("content").notNull(),
    status: varchar("status", { length: 50 }).notNull().default("DRAFT"),
    branchReviewStartDate: timestamp("branchReviewStartDate", { mode: "date", fsp: 3 }),
    branchReviewEndDate: timestamp("branchReviewEndDate", { mode: "date", fsp: 3 }),
    lgaReviewStartDate: timestamp("lgaReviewStartDate", { mode: "date", fsp: 3 }),
    lgaReviewEndDate: timestamp("lgaReviewEndDate", { mode: "date", fsp: 3 }),
    stateReviewStartDate: timestamp("stateReviewStartDate", { mode: "date", fsp: 3 }),
    stateReviewEndDate: timestamp("stateReviewEndDate", { mode: "date", fsp: 3 }),
    nationalReviewStartDate: timestamp("nationalReviewStartDate", { mode: "date", fsp: 3 }),
    nationalReviewEndDate: timestamp("nationalReviewEndDate", { mode: "date", fsp: 3 }),
    documentUrl: text("documentUrl"),
    createdBy: varchar("createdBy", { length: 255 }).notNull().references(() => users.id),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: timestamp("updatedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`).$defaultFn(() => new Date()).$onUpdateFn(() => new Date()),
});

export const constitutionReviewers = mysqlTable("constitution_reviewers", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    constitutionId: varchar("constitutionId", { length: 255 }).notNull().references(() => constitutions.id, { onDelete: "cascade" }),
    userId: varchar("userId", { length: 255 }).notNull().references(() => users.id),
    assignedAt: timestamp("assignedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    assignedBy: varchar("assignedBy", { length: 255 }).notNull().references(() => users.id),
});

export const constitutionFeedbackLevelEnum = mysqlEnum('constitutionFeedbackLevel', ['MEMBER', 'LGA_COLLATION', 'STATE_COLLATION', 'NATIONAL_COLLATION']);

export const constitutionFeedback = mysqlTable("constitution_feedback", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    constitutionId: varchar("constitutionId", { length: 255 }).notNull().references(() => constitutions.id, { onDelete: "cascade" }),
    userId: varchar("userId", { length: 255 }).notNull().references(() => users.id),
    level: constitutionFeedbackLevelEnum.default('MEMBER'),
    memberId: varchar("memberId", { length: 255 }), // e.g. TMC/2026/001
    jurisdictionBranchId: varchar("jurisdictionBranchId", { length: 255 }),
    jurisdictionLgaId: varchar("jurisdictionLgaId", { length: 255 }),
    jurisdictionStateId: varchar("jurisdictionStateId", { length: 255 }),
    comment: text("comment").notNull(),
    section: varchar("section", { length: 255 }),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
});

// ─── Meeting Notes — OneNote-like ──────────────────────────────────────────
export const meetingNoteSectionEnum = mysqlEnum('section', ['GENERAL','AGENDA','MINUTES','DECISIONS','ACTIONS','FOLLOW_UP']);

export const meetingNotes = mysqlTable("meeting_notes", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    meetingId: varchar("meetingId", { length: 255 }).references(() => meetings.id, { onDelete: "cascade" }),
    programmeId: varchar("programmeId", { length: 255 }).references(() => programmes.id, { onDelete: "cascade" }),
    title: varchar("title", { length: 255 }).notNull(),
    section: meetingNoteSectionEnum.default('GENERAL'),
    content: json("content"), // Tiptap JSON
    html: text("html"), // rendered HTML for quick view
    plainText: text("plainText"),
    createdBy: varchar("createdBy", { length: 255 }).notNull().references(() => users.id),
    updatedBy: varchar("updatedBy", { length: 255 }).references(() => users.id),
    isShared: boolean("isShared").default(false),
    version: int("version").default(1),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: timestamp("updatedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`).$defaultFn(() => new Date()).$onUpdateFn(() => new Date()),
});

export const meetingNoteVersions = mysqlTable("meeting_note_versions", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    noteId: varchar("noteId", { length: 255 }).notNull().references(() => meetingNotes.id, { onDelete: "cascade" }),
    content: json("content"),
    html: text("html"),
    version: int("version").notNull(),
    createdBy: varchar("createdBy", { length: 255 }).references(() => users.id),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
});

export const meetingNotesRelations = relations(meetingNotes, ({ one, many }) => ({
    meeting: one(meetings, { fields: [meetingNotes.meetingId], references: [meetings.id] }),
    programme: one(programmes, { fields: [meetingNotes.programmeId], references: [programmes.id] }),
    creator: one(users, { fields: [meetingNotes.createdBy], references: [users.id] }),
    versions: many(meetingNoteVersions),
}));

export const meetingNoteVersionsRelations = relations(meetingNoteVersions, ({ one }) => ({
    note: one(meetingNotes, { fields: [meetingNoteVersions.noteId], references: [meetingNotes.id] }),
}));

export const meetingActionItemStatusEnum = mysqlEnum('status', ['OPEN', 'IN_PROGRESS', 'COMPLETED']);

export const meetingActionItems = mysqlTable("meeting_action_items", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    meetingId: varchar("meetingId", { length: 255 }).notNull().references(() => meetings.id, { onDelete: "cascade" }),
    title: varchar("title", { length: 500 }).notNull(),
    description: text("description"),
    assignedTo: varchar("assignedTo", { length: 255 }).references(() => users.id, { onDelete: "set null" }),
    dueDate: timestamp("dueDate", { mode: "date", fsp: 3 }),
    status: meetingActionItemStatusEnum.default('OPEN'),
    createdBy: varchar("createdBy", { length: 255 }).notNull().references(() => users.id),
    completedAt: timestamp("completedAt", { mode: "date", fsp: 3 }),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: timestamp("updatedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`).$defaultFn(() => new Date()).$onUpdateFn(() => new Date()),
}, (t) => ({
    meetingIdx: index("meeting_action_items_meeting_idx").on(t.meetingId),
    assigneeIdx: index("meeting_action_items_assignee_idx").on(t.assignedTo),
}));

export const meetingActionItemsRelations = relations(meetingActionItems, ({ one }) => ({
    meeting: one(meetings, { fields: [meetingActionItems.meetingId], references: [meetings.id] }),
    assignee: one(users, { fields: [meetingActionItems.assignedTo], references: [users.id] }),
    creator: one(users, { fields: [meetingActionItems.createdBy], references: [users.id] }),
}));

// ─── Real-Time Contests (Isolated from competitions) ───────────────────────
export const contestCategoryEnum = mysqlEnum('category', ['QURAN','DEBATE','WRITTEN','OTHER']);
export const contestFormatEnum = mysqlEnum('format', ['PHYSICAL','VIRTUAL','HYBRID']);
export const contestStatusEnum = mysqlEnum('status', ['DRAFT','OPEN','ONGOING','CLOSED','COMPLETED']);
export const contestPhaseTypeEnum = mysqlEnum('type', ['PRELIM','SEMI','FINAL']);
export const contestPhaseStatusEnum = mysqlEnum('status', ['SCHEDULED','ONGOING','COMPLETED']);
export const contestRepresentativeStatusEnum = mysqlEnum('status', ['REGISTERED','CALLED','DISQUALIFIED','PROMOTED','PAID']);
export const contestCallStatusEnum = mysqlEnum('status', ['QUEUED','CALLED','GRADING','COMPLETED']);
export const contestWrittenStatusEnum = mysqlEnum('status', ['DRAFT','SUBMITTED']);

export const contestEvents = mysqlTable("contest_events", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    organizationId: varchar("organizationId", { length: 255 }).references(() => organizations.id, { onDelete: "cascade" }),
    title: varchar("title", { length: 255 }).notNull(),
    description: text("description"),
    category: contestCategoryEnum.notNull(),
    format: contestFormatEnum.default('PHYSICAL'),
    year: int("year").notNull(),
    level: orgLevelEnum.notNull(),
    status: contestStatusEnum.default('DRAFT'),
    rruleString: varchar("rruleString", { length: 500 }),
    seriesId: varchar("seriesId", { length: 255 }),
    targetAudience: targetAudienceEnum.default('PUBLIC'),
    paymentRequired: boolean("paymentRequired").default(false),
    amount: decimal("amount", { precision: 10, scale: 2 }).default("0.00"),
    earlyBirdAmount: decimal("earlyBirdAmount", { precision: 10, scale: 2 }),
    earlyBirdDeadline: timestamp("earlyBirdDeadline", { mode: "date", fsp: 3 }),
    allowInstallments: boolean("allowInstallments").default(false),
    minInstallmentAmount: decimal("minInstallmentAmount", { precision: 10, scale: 2 }).default("0.00"),
    hasCertificate: boolean("hasCertificate").default(false),
    createdBy: varchar("createdBy", { length: 255 }).notNull().references(() => users.id),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: timestamp("updatedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`).$defaultFn(() => new Date()).$onUpdateFn(() => new Date()),
});

export const contestPhases = mysqlTable("contest_phases", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    contestId: varchar("contestId", { length: 255 }).notNull().references(() => contestEvents.id, { onDelete: "cascade" }),
    phaseNo: int("phaseNo").notNull(),
    title: varchar("title", { length: 255 }).notNull(),
    type: contestPhaseTypeEnum.notNull(),
    level: orgLevelEnum.notNull(),
    organizationId: varchar("organizationId", { length: 255 }).references(() => organizations.id),
    venue: varchar("venue", { length: 255 }),
    startAt: timestamp("startAt", { mode: "date", fsp: 3 }),
    endAt: timestamp("endAt", { mode: "date", fsp: 3 }),
    status: contestPhaseStatusEnum.default('SCHEDULED'),
    meetingId: varchar("meetingId", { length: 255 }).references(() => meetings.id, { onDelete: "set null" }),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: timestamp("updatedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`).$defaultFn(() => new Date()).$onUpdateFn(() => new Date()),
});

export const contestRepresentatives = mysqlTable("contest_representatives", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    contestId: varchar("contestId", { length: 255 }).notNull().references(() => contestEvents.id, { onDelete: "cascade" }),
    phaseId: varchar("phaseId", { length: 255 }).references(() => contestPhases.id, { onDelete: "cascade" }),
    organizationId: varchar("organizationId", { length: 255 }).notNull().references(() => organizations.id),
    participantName: varchar("participantName", { length: 255 }).notNull(),
    participantUserId: varchar("participantUserId", { length: 255 }).references(() => users.id, { onDelete: "set null" }),
    category: varchar("category", { length: 100 }),
    status: contestRepresentativeStatusEnum.default('REGISTERED'),
    lockedAmount: decimal("lockedAmount", { precision: 10, scale: 2 }),
    paymentStatus: paymentStatusEnum.default('PENDING'),
    paymentRef: varchar("paymentRef", { length: 255 }),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: timestamp("updatedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`).$defaultFn(() => new Date()).$onUpdateFn(() => new Date()),
});

export const contestTimetable = mysqlTable("contest_timetable", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    phaseId: varchar("phaseId", { length: 255 }).notNull().references(() => contestPhases.id, { onDelete: "cascade" }),
    participantId: varchar("participantId", { length: 255 }).notNull().references(() => contestRepresentatives.id, { onDelete: "cascade" }),
    slotOrder: int("slotOrder").notNull(),
    scheduledAt: timestamp("scheduledAt", { mode: "date", fsp: 3 }),
    durationMin: int("durationMin").default(5),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
});

export const contestCalls = mysqlTable("contest_calls", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    phaseId: varchar("phaseId", { length: 255 }).notNull().references(() => contestPhases.id, { onDelete: "cascade" }),
    participantId: varchar("participantId", { length: 255 }).notNull().references(() => contestRepresentatives.id, { onDelete: "cascade" }),
    queueOrder: int("queueOrder").notNull(),
    status: contestCallStatusEnum.default('QUEUED'),
    liveRoomId: varchar("liveRoomId", { length: 255 }),
    calledAt: timestamp("calledAt", { mode: "date", fsp: 3 }),
    completedAt: timestamp("completedAt", { mode: "date", fsp: 3 }),
    calledBy: varchar("calledBy", { length: 255 }).references(() => users.id),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
});

export const contestScores = mysqlTable("contest_scores", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    callId: varchar("callId", { length: 255 }).notNull().references(() => contestCalls.id, { onDelete: "cascade" }),
    judgeId: varchar("judgeId", { length: 255 }).notNull().references(() => users.id, { onDelete: "cascade" }),
    criteria: json("criteria").notNull(),
    total: int("total").notNull(),
    comment: text("comment"),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
}, (t) => ({
    uniqueCallJudge: uniqueIndex("contest_scores_call_judge_unique").on(t.callId, t.judgeId),
}));

export const contestResults = mysqlTable("contest_results", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    phaseId: varchar("phaseId", { length: 255 }).notNull().references(() => contestPhases.id, { onDelete: "cascade" }),
    participantId: varchar("participantId", { length: 255 }).notNull().references(() => contestRepresentatives.id, { onDelete: "cascade" }),
    totalScore: int("totalScore").notNull(),
    avgScore: decimal("avgScore", { precision: 5, scale: 2 }).notNull(),
    rank: int("rank").notNull(),
    promoted: boolean("promoted").default(false),
    decidedAt: timestamp("decidedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
});

export const contestWritten = mysqlTable("contest_written", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    phaseId: varchar("phaseId", { length: 255 }).notNull().references(() => contestPhases.id, { onDelete: "cascade" }),
    participantId: varchar("participantId", { length: 255 }).notNull().references(() => contestRepresentatives.id, { onDelete: "cascade" }),
    prompt: text("prompt"),
    answer: json("answer"),
    html: text("html"),
    plainText: text("plainText"),
    submittedAt: timestamp("submittedAt", { mode: "date", fsp: 3 }),
    timeSpentSec: int("timeSpentSec").default(0),
    status: contestWrittenStatusEnum.default('DRAFT'),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: timestamp("updatedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`).$defaultFn(() => new Date()).$onUpdateFn(() => new Date()),
});

export const contestPayments = mysqlTable("contest_payments", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    representativeId: varchar("representativeId", { length: 255 }).notNull().references(() => contestRepresentatives.id, { onDelete: "cascade" }),
    paymentId: varchar("paymentId", { length: 255 }).notNull().references(() => payments.id, { onDelete: "cascade" }),
    amount: decimal("amount", { precision: 10, scale: 2 }).notNull(),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
});

// ─── Contest Quiz (isolated) ─────────────────────────────────────────────────
export const contestQuizModeEnum = mysqlEnum('mode', ['LIVE_SYNC_RACE','ASYNC_STANDARD']);
export const contestQuizAttemptStatusEnum = mysqlEnum('status', ['IN_PROGRESS','COMPLETED','DISQUALIFIED']);

export const contestQuizzes = mysqlTable("contest_quizzes", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    phaseId: varchar("phaseId", { length: 255 }).notNull().references(() => contestPhases.id, { onDelete: "cascade" }),
    title: varchar("title", { length: 255 }).notNull(),
    description: text("description"),
    mode: contestQuizModeEnum.notNull(),
    durationSec: int("durationSec").default(60),
    // For LIVE_SYNC_RACE only: question reveal time per question (seconds)
    questionWindowSec: int("questionWindowSec").default(30),
    maxAttempts: int("maxAttempts").default(1),
    shuffleQuestions: boolean("shuffleQuestions").default(false),
    startsAt: timestamp("startsAt", { mode: "date", fsp: 3 }),
    endsAt: timestamp("endsAt", { mode: "date", fsp: 3 }),
    published: boolean("published").default(false),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: timestamp("updatedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`).$defaultFn(() => new Date()).$onUpdateFn(() => new Date()),
});

export const contestQuizQuestions = mysqlTable("contest_quiz_questions", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    quizId: varchar("quizId", { length: 255 }).notNull().references(() => contestQuizzes.id, { onDelete: "cascade" }),
    questionNo: int("questionNo").notNull(),
    prompt: text("prompt").notNull(),
    imageUrl: varchar("imageUrl", { length: 500 }),
    points: int("points").default(1),
    correctOptionId: varchar("correctOptionId", { length: 255 }),
    explanation: text("explanation"),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
});

export const contestQuizOptions = mysqlTable("contest_quiz_options", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    questionId: varchar("questionId", { length: 255 }).notNull().references(() => contestQuizQuestions.id, { onDelete: "cascade" }),
    label: varchar("label", { length: 500 }).notNull(),
    optionNo: int("optionNo").notNull(),
    createdAt: timestamp("createdAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
});

export const contestQuizAttempts = mysqlTable("contest_quiz_attempts", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    quizId: varchar("quizId", { length: 255 }).notNull().references(() => contestQuizzes.id, { onDelete: "cascade" }),
    participantId: varchar("participantId", { length: 255 }).notNull().references(() => contestRepresentatives.id, { onDelete: "cascade" }),
    userId: varchar("userId", { length: 255 }).references(() => users.id, { onDelete: "set null" }),
    status: contestQuizAttemptStatusEnum.default('IN_PROGRESS'),
    totalScore: int("totalScore").default(0),
    correctCount: int("correctCount").default(0),
    totalTimeMs: int("totalTimeMs").default(0),
    finishedAt: timestamp("finishedAt", { mode: "date", fsp: 3 }),
    startedAt: timestamp("startedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
});

export const contestQuizAnswers = mysqlTable("contest_quiz_answers", {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => uuidv4()),
    attemptId: varchar("attemptId", { length: 255 }).notNull().references(() => contestQuizAttempts.id, { onDelete: "cascade" }),
    questionId: varchar("questionId", { length: 255 }).notNull().references(() => contestQuizQuestions.id, { onDelete: "cascade" }),
    selectedOptionId: varchar("selectedOptionId", { length: 255 }),
    isCorrect: boolean("isCorrect").default(false),
    pointsEarned: int("pointsEarned").default(0),
    timeMs: int("timeMs").default(0),
    // For LIVE_SYNC_RACE: the timestamp of the click, used to find fastest correct answer
    submittedAt: timestamp("submittedAt", { mode: "date", fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`),
}, (t) => ({
    uniqueAttemptQuestion: uniqueIndex("contest_quiz_answer_attempt_q_unique").on(t.attemptId, t.questionId),
}));

// Relations for contests
export const contestEventsRelations = relations(contestEvents, ({ one, many }) => ({
    organization: one(organizations, { fields: [contestEvents.organizationId], references: [organizations.id] }),
    creator: one(users, { fields: [contestEvents.createdBy], references: [users.id] }),
    phases: many(contestPhases),
}));
export const contestPhasesRelations = relations(contestPhases, ({ one, many }) => ({
    contest: one(contestEvents, { fields: [contestPhases.contestId], references: [contestEvents.id] }),
    organization: one(organizations, { fields: [contestPhases.organizationId], references: [organizations.id] }),
    meeting: one(meetings, { fields: [contestPhases.meetingId], references: [meetings.id] }),
    representatives: many(contestRepresentatives),
    timetable: many(contestTimetable),
    calls: many(contestCalls),
    results: many(contestResults),
}));
export const contestRepresentativesRelations = relations(contestRepresentatives, ({ one, many }) => ({
    contest: one(contestEvents, { fields: [contestRepresentatives.contestId], references: [contestEvents.id] }),
    phase: one(contestPhases, { fields: [contestRepresentatives.phaseId], references: [contestPhases.id] }),
    organization: one(organizations, { fields: [contestRepresentatives.organizationId], references: [organizations.id] }),
    participant: one(users, { fields: [contestRepresentatives.participantUserId], references: [users.id] }),
    timetable: many(contestTimetable),
}));
export const contestCallsRelations = relations(contestCalls, ({ one, many }) => ({
    phase: one(contestPhases, { fields: [contestCalls.phaseId], references: [contestPhases.id] }),
    participant: one(contestRepresentatives, { fields: [contestCalls.participantId], references: [contestRepresentatives.id] }),
    caller: one(users, { fields: [contestCalls.calledBy], references: [users.id] }),
    scores: many(contestScores),
}));
export const contestScoresRelations = relations(contestScores, ({ one }) => ({
    call: one(contestCalls, { fields: [contestScores.callId], references: [contestCalls.id] }),
    judge: one(users, { fields: [contestScores.judgeId], references: [users.id] }),
}));

