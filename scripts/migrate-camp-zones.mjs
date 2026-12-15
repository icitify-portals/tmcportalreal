import mysql from 'mysql2/promise';
import crypto from 'crypto';

const NITP_PROGRAMME_ID = '74daa437-93c1-4880-aa34-7525526ce2cb';

const NITP_ZONES = [
  {
    code: 'SW1',
    name: 'South West Zone 1',
    venueName: 'Vanguards Academy, Odosengolu',
    address: 'Vanguards Academy, Odosengolu, Ijebu Ode, Ogun State',
    state: 'Ogun',
    contactPhone: '08034978695',
    assignedStates: ['Lagos', 'Ogun'],
    sortOrder: 1,
  },
  {
    code: 'SW2',
    name: 'South West Zone 2',
    venueName: 'Bn Ballo Group of Schools',
    address: 'Bn Ballo Group of Schools, Fatokun Village, Ojebode, off Akaran Road, Ibadan, Oyo State',
    state: 'Oyo',
    contactPhone: '08130899612',
    assignedStates: ['Oyo', 'Osun', 'Ondo', 'Ekiti', 'Kwara'],
    sortOrder: 2,
  },
  {
    code: 'SS',
    name: 'South-South Zone',
    venueName: 'Community Senior Secondary School, Rumuomasi',
    address: 'Community Senior Secondary School, Rumuomasi, Port Harcourt, Rivers State',
    state: 'Rivers',
    contactPhone: '08060954356',
    assignedStates: [
      'Rivers', 'Bayelsa', 'Delta', 'Edo', 'Akwa Ibom', 'Cross River',
      'Abia', 'Anambra', 'Ebonyi', 'Enugu', 'Imo',
    ],
    sortOrder: 3,
  },
  {
    code: 'NORTH',
    name: 'Northern Zone',
    venueName: 'Veragold Hotel, PSIN',
    address: 'Veragold Hotel, Public Service Institute of Nigeria (PSIN), Kubwa Expressway, Abuja, Federal Capital Territory, Abuja',
    state: 'FCT',
    contactPhone: '08055515284',
    assignedStates: [
      'FCT', 'Abuja', 'Federal Capital Territory', 'Niger', 'Kaduna', 'Kano',
      'Kogi', 'Nasarawa', 'Plateau', 'Benue', 'Bauchi', 'Borno', 'Gombe',
      'Jigawa', 'Katsina', 'Kebbi', 'Sokoto', 'Taraba', 'Yobe', 'Zamfara', 'Adamawa',
    ],
    sortOrder: 4,
  },
];

const TABLES_TO_ADD_ZONE = [
  'programme_registrations',
  'programme_meal_schedules',
  'programme_meal_ratings',
  'programme_camp_observations',
  'programme_schedules',
  'programme_visitors',
  'programme_gate_passes',
  'programme_vendors',
  'programme_departments',
  'programme_department_assessments',
  'programme_department_reviews',
  'programme_department_activity_logs',
  'programme_announcements',
  'programme_channel_messages',
  'programme_virtual_configs',
  'programme_virtual_checkins',
  'programme_virtual_questions',
];

async function run() {
  const conn = await mysql.createConnection(process.env.DATABASE_URL);
  console.log('Connected to database.');

  // 1. Create programme_camp_zones
  await conn.query(`
    CREATE TABLE IF NOT EXISTS programme_camp_zones (
      id VARCHAR(255) PRIMARY KEY,
      programmeId VARCHAR(255) NOT NULL,
      code VARCHAR(50) NOT NULL,
      name VARCHAR(255) NOT NULL,
      venueName VARCHAR(255) NULL,
      address TEXT NULL,
      state VARCHAR(100) NULL,
      contactPhone VARCHAR(100) NULL,
      nextActionTicker TEXT NULL,
      assignedStates JSON NULL,
      isActive BOOLEAN DEFAULT TRUE,
      sortOrder INT DEFAULT 0,
      createdAt TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP(3),
      updatedAt TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
      INDEX idx_camp_zones_programme (programmeId),
      UNIQUE KEY uq_camp_zones_prog_code (programmeId, code),
      CONSTRAINT fk_camp_zones_programme FOREIGN KEY (programmeId) REFERENCES programmes(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  console.log('Ensured table programme_camp_zones.');

  // 2. Create programme_camp_zone_officers
  await conn.query(`
    CREATE TABLE IF NOT EXISTS programme_camp_zone_officers (
      id VARCHAR(255) PRIMARY KEY,
      programmeId VARCHAR(255) NOT NULL,
      campZoneId VARCHAR(255) NOT NULL,
      userId VARCHAR(255) NOT NULL,
      role VARCHAR(50) NOT NULL DEFAULT 'ZONE_COORDINATOR',
      assignedBy VARCHAR(255) NULL,
      createdAt TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP(3),
      INDEX idx_zone_officers_prog (programmeId),
      INDEX idx_zone_officers_zone (campZoneId),
      INDEX idx_zone_officers_user (userId),
      CONSTRAINT fk_zone_officers_prog FOREIGN KEY (programmeId) REFERENCES programmes(id) ON DELETE CASCADE,
      CONSTRAINT fk_zone_officers_zone FOREIGN KEY (campZoneId) REFERENCES programme_camp_zones(id) ON DELETE CASCADE,
      CONSTRAINT fk_zone_officers_user FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  console.log('Ensured table programme_camp_zone_officers.');

  // 3. Add nullable campZoneId column + index to all Camp Ops tables
  for (const table of TABLES_TO_ADD_ZONE) {
    const [cols] = await conn.query(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = 'campZoneId'`,
      [table]
    );
    if (cols.length === 0) {
      await conn.query(`ALTER TABLE \`${table}\` ADD COLUMN campZoneId VARCHAR(255) NULL AFTER programmeId`);
      await conn.query(`ALTER TABLE \`${table}\` ADD INDEX \`idx_${table.slice(0, 40)}_zone\` (campZoneId)`);
      console.log(`  + Added campZoneId to ${table}`);
    } else {
      console.log(`  = ${table}.campZoneId already exists`);
    }
  }

  // 4. Seed the 4 NITP 1448 camp zones if NITP programme exists
  const [nitpRows] = await conn.query(`SELECT id, title FROM programmes WHERE id = ?`, [NITP_PROGRAMME_ID]);
  if (nitpRows.length > 0) {
    console.log(`Seeding 4 camp zones for ${nitpRows[0].title}...`);
    const zoneIdsByCode = {};
    for (const z of NITP_ZONES) {
      const [existing] = await conn.query(
        `SELECT id FROM programme_camp_zones WHERE programmeId = ? AND code = ?`,
        [NITP_PROGRAMME_ID, z.code]
      );
      if (existing.length > 0) {
        zoneIdsByCode[z.code] = existing[0].id;
        await conn.query(
          `UPDATE programme_camp_zones SET name=?, venueName=?, address=?, state=?, contactPhone=?, assignedStates=?, sortOrder=? WHERE id=?`,
          [z.name, z.venueName, z.address, z.state, z.contactPhone, JSON.stringify(z.assignedStates), z.sortOrder, existing[0].id]
        );
        console.log(`  = Updated zone ${z.code}: ${z.name}`);
      } else {
        const id = crypto.randomUUID();
        zoneIdsByCode[z.code] = id;
        await conn.query(
          `INSERT INTO programme_camp_zones (id, programmeId, code, name, venueName, address, state, contactPhone, assignedStates, isActive, sortOrder)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, TRUE, ?)`,
          [id, NITP_PROGRAMME_ID, z.code, z.name, z.venueName, z.address, z.state, z.contactPhone, JSON.stringify(z.assignedStates), z.sortOrder]
        );
        console.log(`  + Created zone ${z.code}: ${z.name}`);
      }
    }

    // 5. Auto-assign existing NITP delegates without campZoneId based on state
    let totalAssigned = 0;
    for (const z of NITP_ZONES) {
      const lowerStates = z.assignedStates.map(s => s.toLowerCase());
      const placeholders = lowerStates.map(() => '?').join(',');
      const [res] = await conn.query(
        `UPDATE programme_registrations
         SET campZoneId = ?
         WHERE programmeId = ? AND campZoneId IS NULL AND LOWER(TRIM(COALESCE(state, ''))) IN (${placeholders})`,
        [zoneIdsByCode[z.code], NITP_PROGRAMME_ID, ...lowerStates]
      );
      totalAssigned += res.affectedRows;
      console.log(`  -> Assigned ${res.affectedRows} delegates to ${z.code}`);
    }
    console.log(`Total NITP delegates auto-assigned to camp zones: ${totalAssigned}`);
  } else {
    console.log('NITP programme ID not found in this DB; skipping NITP seed.');
  }

  await conn.end();
  console.log('Migration complete.');
}

run().catch(err => {
  console.error('Migration failed:', err);
  process.exit(1);
});
