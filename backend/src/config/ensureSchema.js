// Ensure DB schema supports custom statuses + done status logic.
// This is intentionally safe for existing DBs: it creates missing tables and
// applies minimal ALTERs without dropping user data.

const mysql = require('mysql2/promise');
require('dotenv').config();

async function tableExists(conn, schema, table) {
  const [rows] = await conn.execute(
    `
    SELECT COUNT(*) AS c
    FROM information_schema.tables
    WHERE table_schema=? AND table_name=? LIMIT 1
    `,
    [schema, table]
  );
  return (rows[0]?.c || 0) > 0;
}

async function ensureSchema() {
  const config = {
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'prosamyak',
  };

  const conn = await mysql.createConnection(config);
  const DB = process.env.DB_NAME || 'prosamyak';

  try {
    // 1) Ensure issues.status is compatible with custom status keys
    // Older versions used ENUM('TODO','IN_PROGRESS','REVIEW','DONE').
    await conn.execute(
      `ALTER TABLE issues
       MODIFY status VARCHAR(50) NOT NULL DEFAULT 'TODO'`
    ).catch(() => {});

    // 2) Create issue_statuses if missing
    const exists = await tableExists(conn, DB, 'issue_statuses');
    if (!exists) {
      await conn.execute(`
        CREATE TABLE issue_statuses (
          id          VARCHAR(36)  PRIMARY KEY,
          project_id  VARCHAR(36)  NOT NULL,
          key_code    VARCHAR(50)  NOT NULL,
          name        VARCHAR(120) NOT NULL,
          color       VARCHAR(20)  DEFAULT '#8b949e',
          position    INT          DEFAULT 0,
          is_done     TINYINT(1)   DEFAULT 0,
          created_at  DATETIME     DEFAULT CURRENT_TIMESTAMP,
          updated_at  DATETIME     DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
          UNIQUE KEY unique_status (project_id, key_code),
          INDEX idx_project_pos (project_id, position)
        ) ENGINE=InnoDB
      `);
    }

    // 2.0) Create custom fields tables if missing
    const cfExists = await tableExists(conn, DB, 'custom_fields');
    if (!cfExists) {
      await conn.execute(`
        CREATE TABLE custom_fields (
          id          VARCHAR(36)  PRIMARY KEY,
          project_id  VARCHAR(36)  NOT NULL,
          name        VARCHAR(150) NOT NULL,
          type        VARCHAR(50)  NOT NULL DEFAULT 'TEXT',
          options     JSON         DEFAULT NULL,
          created_at  DATETIME     DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
          INDEX idx_project (project_id)
        ) ENGINE=InnoDB
      `);
      await conn.execute(`
        CREATE TABLE issue_custom_fields (
          issue_id        VARCHAR(36) NOT NULL,
          custom_field_id VARCHAR(36) NOT NULL,
          field_value     TEXT,
          PRIMARY KEY (issue_id, custom_field_id),
          FOREIGN KEY (issue_id) REFERENCES issues(id) ON DELETE CASCADE,
          FOREIGN KEY (custom_field_id) REFERENCES custom_fields(id) ON DELETE CASCADE
        ) ENGINE=InnoDB
      `);
    }

    // 2.1) Create epics table if missing
    const epicsExists = await tableExists(conn, DB, 'epics');
    if (!epicsExists) {
      await conn.execute(`
        CREATE TABLE epics (
          id          VARCHAR(36)  PRIMARY KEY,
          name        VARCHAR(150) NOT NULL,
          description TEXT,
          color       VARCHAR(20)  DEFAULT '#3b82f6',
          project_id  VARCHAR(36)  NOT NULL,
          created_at  DATETIME     DEFAULT CURRENT_TIMESTAMP,
          updated_at  DATETIME     DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
          INDEX idx_project (project_id)
        ) ENGINE=InnoDB
      `);
    }

    // 2.2) Create work_logs table if missing
    const wlExists = await tableExists(conn, DB, 'work_logs');
    if (!wlExists) {
      await conn.execute(`
        CREATE TABLE work_logs (
          id          VARCHAR(36)  PRIMARY KEY,
          issue_id    VARCHAR(36)  NOT NULL,
          user_id     VARCHAR(36)  NOT NULL,
          time_spent  INT          NOT NULL,
          comment     TEXT,
          created_at  DATETIME     DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (issue_id) REFERENCES issues(id) ON DELETE CASCADE,
          FOREIGN KEY (user_id)  REFERENCES users(id)  ON DELETE CASCADE,
          INDEX idx_issue (issue_id),
          INDEX idx_user  (user_id)
        ) ENGINE=InnoDB
      `);
    }

    // 2.3) Add epic_id and sub_module_id to issues if missing
    const [epicColRes] = await conn.execute(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS 
       WHERE TABLE_SCHEMA=? AND TABLE_NAME='issues' AND COLUMN_NAME='epic_id' LIMIT 1`,
      [DB]
    );
    if (epicColRes.length === 0) {
      await conn.execute(
        `ALTER TABLE issues ADD COLUMN epic_id VARCHAR(36) DEFAULT NULL`
      ).catch(() => {});
      await conn.execute(
        `ALTER TABLE issues ADD CONSTRAINT fk_epic FOREIGN KEY (epic_id) REFERENCES epics(id) ON DELETE SET NULL`
      ).catch(() => {});
    }

    // sub_modules table
    const smExists = await tableExists(conn, DB, 'sub_modules');
    if (!smExists) {
      await conn.execute(`
        CREATE TABLE sub_modules (
          id          VARCHAR(36)  PRIMARY KEY,
          name        VARCHAR(150) NOT NULL,
          epic_id     VARCHAR(36)  NOT NULL,
          project_id  VARCHAR(36)  NOT NULL,
          created_at  DATETIME     DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (epic_id) REFERENCES epics(id) ON DELETE CASCADE,
          FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
          INDEX idx_epic (epic_id),
          INDEX idx_project (project_id)
        ) ENGINE=InnoDB
      `);
    }

    const [smColRes] = await conn.execute(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS 
       WHERE TABLE_SCHEMA=? AND TABLE_NAME='issues' AND COLUMN_NAME='sub_module_id' LIMIT 1`,
      [DB]
    );
    if (smColRes.length === 0) {
      await conn.execute(
        `ALTER TABLE issues ADD COLUMN sub_module_id VARCHAR(36) DEFAULT NULL`
      ).catch(() => {});
      await conn.execute(
        `ALTER TABLE issues ADD CONSTRAINT fk_sub_module FOREIGN KEY (sub_module_id) REFERENCES sub_modules(id) ON DELETE SET NULL`
      ).catch(() => {});
    }


    // 2.4) Add estimation columns to issues if missing
    const [estColRes] = await conn.execute(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS 
       WHERE TABLE_SCHEMA=? AND TABLE_NAME='issues' AND COLUMN_NAME='original_estimate' LIMIT 1`,
      [DB]
    );
    if (estColRes.length === 0) {
      await conn.execute(`
        ALTER TABLE issues 
        ADD COLUMN original_estimate INT DEFAULT 0,
        ADD COLUMN remaining_estimate INT DEFAULT 0,
        ADD COLUMN time_spent INT DEFAULT 0
      `).catch(() => {});
    }

    // 3) Seed default statuses for existing projects if empty
    const [projects] = await conn.execute(`SELECT id FROM projects`);
    for (const p of projects) {
      const [cntRows] = await conn.execute(
        'SELECT COUNT(*) AS c FROM issue_statuses WHERE project_id=?',
        [p.id]
      );
      const count = cntRows[0]?.c || 0;
      if (count === 0) {
        const defaultStatuses = [
          { key_code: 'TODO',          name: 'To Do',        color: '#8b949e', position: 10, is_done: 0 },
          { key_code: 'IN_PROGRESS',  name: 'In Progress', color: '#d29922', position: 20, is_done: 0 },
          { key_code: 'REVIEW',        name: 'Review',       color: '#bc8cff', position: 30, is_done: 0 },
          { key_code: 'DONE',         name: 'Done',         color: '#3fb950', position: 40, is_done: 1 },
        ];
        // Reuse existing uuid generator via mysql uuid() would be DB-specific; use JS uuid via node-uuid
        // Lazy load uuid only here.
        const { v4: uuidv4 } = require('uuid');
        for (const st of defaultStatuses) {
          await conn.execute(
            'INSERT INTO issue_statuses (id,project_id,key_code,name,color,position,is_done) VALUES (?,?,?,?,?,?,?)',
            [uuidv4(), p.id, st.key_code, st.name, st.color, st.position, st.is_done]
          );
        }
      }

      // 4) Enforce exactly one done status per project
      const [doneRows] = await conn.execute(
        'SELECT key_code, position FROM issue_statuses WHERE project_id=? AND is_done=1 ORDER BY position ASC',
        [p.id]
      );
      if (doneRows.length === 0) {
        // Prefer DONE if it exists; else pick first by position.
        const [preferred] = await conn.execute(
          'SELECT key_code FROM issue_statuses WHERE project_id=? AND key_code=? LIMIT 1',
          [p.id, 'DONE']
        );
        const key = preferred[0]?.key_code || doneRows[0]?.key_code || null;
        if (key) {
          await conn.execute('UPDATE issue_statuses SET is_done=1 WHERE project_id=? AND key_code=?', [p.id, key]);
        } else {
          // Fallback: set first status as done
          await conn.execute(
            `
            UPDATE issue_statuses
            SET is_done=1
            WHERE project_id=? AND key_code = (SELECT key_code FROM issue_statuses WHERE project_id=? ORDER BY position ASC, created_at ASC LIMIT 1)
            `,
            [p.id, p.id]
          );
        }
      } else if (doneRows.length > 1) {
        const keepKey = doneRows[0].key_code;
        await conn.execute(
          'UPDATE issue_statuses SET is_done=0 WHERE project_id=? AND key_code<>?',
          [p.id, keepKey]
        );
      }
    }

    // 2.5) Add issue_num to issues if missing and backfill
    const [numColRes] = await conn.execute(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS 
       WHERE TABLE_SCHEMA=? AND TABLE_NAME='issues' AND COLUMN_NAME='issue_num' LIMIT 1`,
      [DB]
    );
    if (numColRes.length === 0) {
      await conn.execute(`ALTER TABLE issues ADD COLUMN issue_num INT DEFAULT 0`).catch(() => {});
      
      // Backfill existing issues per project
      const [projs] = await conn.execute(`SELECT id FROM projects`);
      for (const p of projs) {
        const [iss] = await conn.execute(
          `SELECT id FROM issues WHERE project_id=? ORDER BY created_at ASC`, 
          [p.id]
        );
        for (let i = 0; i < iss.length; i++) {
          await conn.execute(
            `UPDATE issues SET issue_num=? WHERE id=?`, 
            [i + 1, iss[i].id]
          );
        }
      }
      
      // Add unique constraint once filled
      await conn.execute(
        `ALTER TABLE issues ADD UNIQUE INDEX idx_proj_issue_num (project_id, issue_num)`
      ).catch(() => {});
    }

    // 2.6) Add story_points and due_date to issues if missing
    const [spColRes] = await conn.execute(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS 
       WHERE TABLE_SCHEMA=? AND TABLE_NAME='issues' AND COLUMN_NAME='story_points' LIMIT 1`,
      [DB]
    );
    if (spColRes.length === 0) {
      await conn.execute(`ALTER TABLE issues ADD COLUMN story_points INT DEFAULT 0`).catch(() => {});
    }

    const [ddColRes] = await conn.execute(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS 
       WHERE TABLE_SCHEMA=? AND TABLE_NAME='issues' AND COLUMN_NAME='due_date' LIMIT 1`,
      [DB]
    );
    if (ddColRes.length === 0) {
      await conn.execute(`ALTER TABLE issues ADD COLUMN due_date DATE DEFAULT NULL`).catch(() => {});
    }

    // 5) Add position column to users table if missing

    console.log('✅ DB schema ensured (custom statuses ready)');
  } finally {
    await conn.end();
  }
}

module.exports = ensureSchema;

