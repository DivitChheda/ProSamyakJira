
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');
require('dotenv').config();

const config = {
  host:     process.env.DB_HOST     || 'localhost',
  port:     parseInt(process.env.DB_PORT) || 3306,
  user:     process.env.DB_USER     || 'root',
  password: process.env.DB_PASSWORD || '',
};

async function reset() {
  let conn;
  try {
    console.log('\n🚀 Resetting Database and Creating Super Admin\n' + '─'.repeat(40));

    conn = await mysql.createConnection(config);
    const DB = process.env.DB_NAME || 'prosamyak';

    // Create database if not exists
    await conn.query(`CREATE DATABASE IF NOT EXISTS \`${DB}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
    await conn.query(`USE \`${DB}\``);

    // ── DROP TABLES (clean slate) ────────────────────────────────
    await conn.query('SET FOREIGN_KEY_CHECKS = 0');
    const [tables] = await conn.query('SHOW TABLES');
    for (const row of tables) {
      const tableName = Object.values(row)[0];
      await conn.query(`DROP TABLE IF EXISTS \`${tableName}\``);
    }
    await conn.query('SET FOREIGN_KEY_CHECKS = 1');
    console.log('🗑  Old tables dropped');

    // ── CREATE TABLES ────────────────────────────────────────────
    // (Copied from setupDb.js)
    
    // Users
    await conn.query(`
      CREATE TABLE users (
        id          VARCHAR(36)  PRIMARY KEY,
        name        VARCHAR(100) NOT NULL,
        email       VARCHAR(150) UNIQUE NOT NULL,
        password    VARCHAR(255) NOT NULL,
        role        VARCHAR(50)  DEFAULT 'STANDARD',
        position    VARCHAR(100) DEFAULT NULL,
        color       VARCHAR(20)  DEFAULT '#3b82f6',
        avatar_url  VARCHAR(500) DEFAULT NULL,
        created_at  DATETIME     DEFAULT CURRENT_TIMESTAMP,
        updated_at  DATETIME     DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_email (email)
      ) ENGINE=InnoDB
    `);

    // Projects
    await conn.query(`
      CREATE TABLE projects (
        id          VARCHAR(36)  PRIMARY KEY,
        name        VARCHAR(150) NOT NULL,
        key_code    VARCHAR(10)  UNIQUE NOT NULL,
        description TEXT,
        color       VARCHAR(20)  DEFAULT '#3b82f6',
        owner_id    VARCHAR(36)  NOT NULL,
        created_at  DATETIME     DEFAULT CURRENT_TIMESTAMP,
        updated_at  DATETIME     DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE,
        INDEX idx_owner (owner_id)
      ) ENGINE=InnoDB
    `);

    // Project Members
    await conn.query(`
      CREATE TABLE project_members (
        project_id  VARCHAR(36)  NOT NULL,
        user_id     VARCHAR(36)  NOT NULL,
        role        VARCHAR(50)  DEFAULT 'USER',
        joined_at   DATETIME     DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (project_id, user_id),
        FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
        FOREIGN KEY (user_id)    REFERENCES users(id)    ON DELETE CASCADE
      ) ENGINE=InnoDB
    `);

    // Sprints
    await conn.query(`
      CREATE TABLE sprints (
        id          VARCHAR(36)  PRIMARY KEY,
        name        VARCHAR(150) NOT NULL,
        goal        TEXT,
        project_id  VARCHAR(36)  NOT NULL,
        status      ENUM('PLANNED','ACTIVE','COMPLETED') DEFAULT 'PLANNED',
        start_date  DATE         DEFAULT NULL,
        end_date    DATE         DEFAULT NULL,
        created_at  DATETIME     DEFAULT CURRENT_TIMESTAMP,
        updated_at  DATETIME     DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
        INDEX idx_project (project_id),
        INDEX idx_status  (status)
      ) ENGINE=InnoDB
    `);

    // Epics
    await conn.query(`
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

    // Custom Fields
    await conn.query(`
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

    // Issues
    await conn.query(`
      CREATE TABLE issues (
        id          VARCHAR(36)  PRIMARY KEY,
        title       VARCHAR(500) NOT NULL,
        description TEXT,
        type        ENUM('BUG','TASK','STORY') DEFAULT 'TASK',
        priority    ENUM('LOW','MEDIUM','HIGH','URGENT') DEFAULT 'MEDIUM',
        status      VARCHAR(50)  NOT NULL DEFAULT 'TODO',
        project_id  VARCHAR(36)  NOT NULL,
        sprint_id   VARCHAR(36)  DEFAULT NULL,
        epic_id     VARCHAR(36)  DEFAULT NULL,
        assignee_id VARCHAR(36)  DEFAULT NULL,
        reporter_id VARCHAR(36)  NOT NULL,
        unit_tester_id VARCHAR(36)  DEFAULT NULL,
        final_tester_id VARCHAR(36)  DEFAULT NULL,
        approver_id VARCHAR(36)  DEFAULT NULL,
        position    INT          DEFAULT 0,
        issue_num   INT          NOT NULL,
        original_estimate INT    DEFAULT 0,
        remaining_estimate INT   DEFAULT 0,
        time_spent INT           DEFAULT 0,
        story_points INT         DEFAULT 0,
        due_date DATE            DEFAULT NULL,
        created_at  DATETIME     DEFAULT CURRENT_TIMESTAMP,
        updated_at  DATETIME     DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (project_id)  REFERENCES projects(id) ON DELETE CASCADE,
        FOREIGN KEY (sprint_id)   REFERENCES sprints(id)  ON DELETE SET NULL,
        FOREIGN KEY (epic_id)     REFERENCES epics(id)    ON DELETE SET NULL,
        FOREIGN KEY (assignee_id) REFERENCES users(id)    ON DELETE SET NULL,
        FOREIGN KEY (reporter_id) REFERENCES users(id)    ON DELETE CASCADE,
        FOREIGN KEY (unit_tester_id) REFERENCES users(id)  ON DELETE SET NULL,
        FOREIGN KEY (final_tester_id) REFERENCES users(id) ON DELETE SET NULL,
        FOREIGN KEY (approver_id) REFERENCES users(id)     ON DELETE SET NULL,
        UNIQUE KEY idx_proj_issue_num (project_id, issue_num),
        INDEX idx_project  (project_id),
        INDEX idx_sprint   (sprint_id),
        INDEX idx_epic     (epic_id),
        INDEX idx_assignee (assignee_id),
        INDEX idx_status   (status),
        INDEX idx_priority (priority)
      ) ENGINE=InnoDB
    `);

    // Work Logs
    await conn.query(`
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

    // Issue Statuses
    await conn.query(`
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

    // Labels
    await conn.query(`
      CREATE TABLE labels (
        id          VARCHAR(36)  PRIMARY KEY,
        name        VARCHAR(50)  NOT NULL,
        color       VARCHAR(20)  DEFAULT '#3b82f6',
        project_id  VARCHAR(36)  NOT NULL,
        FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
        UNIQUE KEY unique_label (project_id, name)
      ) ENGINE=InnoDB
    `);

    // Issue-Labels
    await conn.query(`
      CREATE TABLE issue_labels (
        issue_id    VARCHAR(36)  NOT NULL,
        label_id    VARCHAR(36)  NOT NULL,
        PRIMARY KEY (issue_id, label_id),
        FOREIGN KEY (issue_id) REFERENCES issues(id) ON DELETE CASCADE,
        FOREIGN KEY (label_id) REFERENCES labels(id) ON DELETE CASCADE
      ) ENGINE=InnoDB
    `);

    // Issue Custom Fields
    await conn.query(`
      CREATE TABLE issue_custom_fields (
        issue_id        VARCHAR(36) NOT NULL,
        custom_field_id VARCHAR(36) NOT NULL,
        field_value     TEXT,
        PRIMARY KEY (issue_id, custom_field_id),
        FOREIGN KEY (issue_id) REFERENCES issues(id) ON DELETE CASCADE,
        FOREIGN KEY (custom_field_id) REFERENCES custom_fields(id) ON DELETE CASCADE
      ) ENGINE=InnoDB
    `);

    // Comments
    await conn.query(`
      CREATE TABLE comments (
        id          VARCHAR(36)  PRIMARY KEY,
        content     TEXT         NOT NULL,
        issue_id    VARCHAR(36)  NOT NULL,
        author_id   VARCHAR(36)  NOT NULL,
        created_at  DATETIME     DEFAULT CURRENT_TIMESTAMP,
        updated_at  DATETIME     DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (issue_id)  REFERENCES issues(id) ON DELETE CASCADE,
        FOREIGN KEY (author_id) REFERENCES users(id)  ON DELETE CASCADE,
        INDEX idx_issue (issue_id)
      ) ENGINE=InnoDB
    `);

    // Activity Log
    await conn.query(`
      CREATE TABLE activities (
        id          VARCHAR(36)  PRIMARY KEY,
        action      VARCHAR(100) NOT NULL,
        entity_type VARCHAR(50)  NOT NULL,
        entity_id   VARCHAR(36)  NOT NULL,
        entity_name VARCHAR(500) NOT NULL,
        user_id     VARCHAR(36)  NOT NULL,
        meta        JSON         DEFAULT NULL,
        created_at  DATETIME     DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        INDEX idx_entity (entity_type, entity_id),
        INDEX idx_user   (user_id),
        INDEX idx_created(created_at)
      ) ENGINE=InnoDB
    `);

    console.log('✅ All tables created');

    // ── CREATE REQUESTED SUPER ADMIN ─────────────────────────────
    const adminEmail = "chanchal.d@esamyak.in";
    const adminPassword = "chanchal@2";
    const adminName = "Chanchal";
    const adminId = uuidv4();
    const hashedPassword = await bcrypt.hash(adminPassword, 10);

    await conn.execute(
      'INSERT INTO users (id, name, email, password, role, color) VALUES (?, ?, ?, ?, ?, ?)',
      [adminId, adminName, adminEmail, hashedPassword, 'SUPER_ADMIN', '#ef4444']
    );
    console.log(`✅ Super Admin created: ${adminEmail}`);

    // ── CREATE DEFAULT PROJECT ──────────────────────────────────
    const projectId = uuidv4();
    await conn.execute(
      'INSERT INTO projects (id, name, key_code, description, color, owner_id) VALUES (?, ?, ?, ?, ?, ?)',
      [projectId, 'My First Project', 'PRO', 'Welcome to your new workspace', '#3b82f6', adminId]
    );
    
    // Add admin as project member
    await conn.execute(
      'INSERT INTO project_members (project_id, user_id, role) VALUES (?, ?, ?)',
      [projectId, adminId, 'ADMIN']
    );

    // Default statuses
    const defaultStatuses = [
      { key_code: 'TODO',          name: 'To Do',        color: '#8b949e', position: 10, is_done: 0 },
      { key_code: 'IN_PROGRESS',  name: 'In Progress',  color: '#d29922', position: 20, is_done: 0 },
      { key_code: 'REVIEW',        name: 'Review',        color: '#bc8cff', position: 30, is_done: 0 },
      { key_code: 'DONE',          name: 'Done',          color: '#3fb950', position: 40, is_done: 1 },
    ];
    for (const st of defaultStatuses) {
      await conn.execute(
        'INSERT INTO issue_statuses (id, project_id, key_code, name, color, position, is_done) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [uuidv4(), projectId, st.key_code, st.name, st.color, st.position, st.is_done]
      );
    }

    console.log('✅ Default project "My First Project" created');
    console.log('✅ Database is now clean with only one Super Admin user and a default project.');

  } catch (err) {
    console.error('\n❌ Reset failed:', err.message);
    process.exit(1);
  } finally {
    if (conn) await conn.end();
  }
}

reset();
