import Database from 'better-sqlite3';

export interface School {
  readonly id: number;
  readonly name: string;
  readonly schoolType: 'PRIMARY' | 'SECONDARY';
  readonly contactPhone: string | null;
  readonly version: number;
}

export interface SchoolRepository {
  findMissingContact(schoolType: School['schoolType']): School[];
  updateContactPhone(id: number, contactPhone: string, auditReason: string): School;
  auditLog(): readonly { action: string; entityId: number; reason: string }[];
}

export function createSchoolRepository(): SchoolRepository {
  const database = new Database(':memory:');
  database.exec(`
    CREATE TABLE school (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      school_type TEXT NOT NULL,
      contact_phone TEXT,
      version INTEGER NOT NULL
    );
    CREATE TABLE audit_log (
      action TEXT NOT NULL,
      entity_id INTEGER NOT NULL,
      reason TEXT NOT NULL
    );
    INSERT INTO school VALUES
      (1, 'Riverside Secondary School', 'SECONDARY', NULL, 1),
      (2, 'Northwind Primary School', 'PRIMARY', '+1-555-0102', 1),
      (3, 'Lakeside Secondary School', 'SECONDARY', NULL, 1);
  `);

  return {
    findMissingContact(schoolType) {
      return database
        .prepare(
          `SELECT id, name, school_type AS schoolType,
                  contact_phone AS contactPhone, version
             FROM school
            WHERE school_type = ? AND contact_phone IS NULL
            ORDER BY id`,
        )
        .all(schoolType) as School[];
    },
    updateContactPhone(id, contactPhone, auditReason) {
      const transaction = database.transaction(() => {
        const result = database
          .prepare(
            `UPDATE school
                SET contact_phone = ?, version = version + 1
              WHERE id = ?`,
          )
          .run(contactPhone, id);
        if (result.changes !== 1) throw new Error(`School row not found: ${id}`);
        database
          .prepare('INSERT INTO audit_log VALUES (?, ?, ?)')
          .run('updateContactPhone', id, auditReason);
      });
      transaction();
      return database
        .prepare(
          `SELECT id, name, school_type AS schoolType,
                  contact_phone AS contactPhone, version
             FROM school WHERE id = ?`,
        )
        .get(id) as School;
    },
    auditLog() {
      return database
        .prepare(
          `SELECT action, entity_id AS entityId, reason
             FROM audit_log ORDER BY rowid`,
        )
        .all() as { action: string; entityId: number; reason: string }[];
    },
  };
}
