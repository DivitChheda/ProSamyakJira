// backend/src/config/setupDb.js
// Run with: node src/config/setupDb.js
// Creates database, all tables, and seeds demo data

const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');
require('dotenv').config();

const config = {
  host:     process.env.DB_HOST     || 'localhost',
  port:     parseInt(process.env.DB_PORT) || 3306,
  user:     process.env.DB_USER     || 'root',
  password: process.env.DB_PASSWORD || '',
};

async function setup() {
  let conn;
  try {
    console.log('\n🚀 ProSamyak Database Setup\n' + '─'.repeat(40));

    // Connect without specifying a database first
    conn = await mysql.createConnection(config);

    const DB = process.env.DB_NAME || 'prosamyak';

    // Create database
    await conn.query(`CREATE DATABASE IF NOT EXISTS \`${DB}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
    console.log(`✅ Database "${DB}" ready`);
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

    // Project Members (many-to-many)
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

    // Issue Statuses (custom workflow per project)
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

    // Issue-Labels (many-to-many)
    await conn.query(`
      CREATE TABLE issue_labels (
        issue_id    VARCHAR(36)  NOT NULL,
        label_id    VARCHAR(36)  NOT NULL,
        PRIMARY KEY (issue_id, label_id),
        FOREIGN KEY (issue_id) REFERENCES issues(id) ON DELETE CASCADE,
        FOREIGN KEY (label_id) REFERENCES labels(id) ON DELETE CASCADE
      ) ENGINE=InnoDB
    `);

    // Issue Custom Fields (stores values per issue)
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

    // ── SEED DEMO DATA ───────────────────────────────────────────

    const { v4: uuidv4 } = require('uuid');

    // Users
    const users = [
      { id: uuidv4(), name: 'Super Admin',  email: 'superadmin@prosamyak.com', password: 'admin123', role: 'SUPER_ADMIN', color: '#ef4444' },
      { id: uuidv4(), name: 'Priya Sharma', email: 'priya@prosamyak.com',      password: 'admin123', role: 'STANDARD',    color: '#8b5cf6' },
      { id: uuidv4(), name: 'Rohan Dev',    email: 'dev@prosamyak.com',        password: 'dev123',   role: 'STANDARD',    color: '#3b82f6' },
      { id: uuidv4(), name: 'Anika Joshi',  email: 'anika@prosamyak.com',      password: 'dev123',   role: 'STANDARD',    color: '#10b981' },
    ];

    for (const u of users) {
      const hash = await bcrypt.hash(u.password, 10);
      await conn.execute(
        'INSERT INTO users (id,name,email,password,role,color) VALUES (?,?,?,?,?,?)',
        [u.id, u.name, u.email, hash, u.role, u.color]
      );
    }
    console.log('✅ Users seeded (4 demo accounts)');

    // Projects
    const projects = [
      { id: uuidv4(), name: 'ProSamyak Platform', key_code: 'PS', description: 'Core platform development',       color: '#3b82f6', owner_id: users[0].id },
      { id: uuidv4(), name: 'Mobile App',         key_code: 'MA', description: 'iOS and Android client apps',   color: '#8b5cf6', owner_id: users[1].id },
      { id: uuidv4(), name: 'API Gateway',         key_code: 'AG', description: 'RESTful API gateway service',  color: '#10b981', owner_id: users[0].id },
    ];

    for (const p of projects) {
      await conn.execute(
        'INSERT INTO projects (id,name,key_code,description,color,owner_id) VALUES (?,?,?,?,?,?)',
        [p.id, p.name, p.key_code, p.description, p.color, p.owner_id]
      );
      // Add members with project-specific roles
      for (const u of users) {
        let pRole = 'USER';
        if (u.name === 'Priya Sharma') pRole = 'ADMIN';
        if (u.role === 'SUPER_ADMIN') pRole = 'ADMIN';
        
        await conn.execute(
          'INSERT INTO project_members (project_id,user_id,role) VALUES (?,?,?)',
          [p.id, u.id, pRole]
        );
      }
    }
    console.log('✅ Projects seeded (3 projects)');

    // Default statuses per project (exactly one DONE / is_done=1)
    const defaultStatuses = [
      { key_code: 'TODO',          name: 'To Do',        color: '#8b949e', position: 10, is_done: 0 },
      { key_code: 'IN_PROGRESS',  name: 'In Progress',  color: '#d29922', position: 20, is_done: 0 },
      { key_code: 'REVIEW',        name: 'Review',        color: '#bc8cff', position: 30, is_done: 0 },
      { key_code: 'DONE',          name: 'Done',          color: '#3fb950', position: 40, is_done: 1 },
    ];
    for (const p of projects) {
      for (const st of defaultStatuses) {
        await conn.execute(
          'INSERT INTO issue_statuses (id,project_id,key_code,name,color,position,is_done) VALUES (?,?,?,?,?,?,?)',
          [uuidv4(), p.id, st.key_code, st.name, st.color, st.position, st.is_done]
        );
      }
    }

    // Labels
    const labelDefs = [
      { name: 'frontend', color: '#3b82f6' },
      { name: 'backend',  color: '#10b981' },
      { name: 'bug',      color: '#ef4444' },
      { name: 'ux',       color: '#8b5cf6' },
      { name: 'docs',     color: '#f59e0b' },
      { name: 'api',      color: '#06b6d4' },
      { name: 'auth',     color: '#ec4899' },
      { name: 'security', color: '#f97316' },
    ];
    const labelIds = {};
    for (const p of projects) {
      for (const l of labelDefs) {
        const lid = uuidv4();
        await conn.execute(
          'INSERT INTO labels (id,name,color,project_id) VALUES (?,?,?,?)',
          [lid, l.name, l.color, p.id]
        );
        if (!labelIds[p.id]) labelIds[p.id] = {};
        labelIds[p.id][l.name] = lid;
      }
    }

    // Sprints
    const sprints = [
      { id: uuidv4(), name: 'Sprint 1', goal: 'Setup core auth and layout',          project_id: projects[0].id, status: 'COMPLETED', start_date: '2024-01-01', end_date: '2024-01-14' },
      { id: uuidv4(), name: 'Sprint 2', goal: 'Build kanban and issue system',        project_id: projects[0].id, status: 'ACTIVE',    start_date: '2024-01-15', end_date: '2024-01-28' },
      { id: uuidv4(), name: 'Sprint 1', goal: 'Design system and onboarding flow',    project_id: projects[1].id, status: 'ACTIVE',    start_date: '2024-01-10', end_date: '2024-01-24' },
    ];
    for (const s of sprints) {
      s.id = s.id || uuidv4();
      await conn.execute(
        'INSERT INTO sprints (id,name,goal,project_id,status,start_date,end_date) VALUES (?,?,?,?,?,?,?)',
        [s.id, s.name, s.goal, s.project_id, s.status, s.start_date, s.end_date]
      );
    }

    // Issues
    const issueDefs = [
      { title:'Setup authentication system',    description:'Implement JWT login/register with role-based access.',  type:'TASK',  priority:'HIGH',   status:'DONE',        project_id: projects[0].id, sprint_id: sprints[0].id, assignee_id: users[2].id, reporter_id: users[0].id, labels:['backend','auth']     },
      { title:'Design dashboard layout',         description:'Create responsive dashboard with stats cards.',         type:'TASK',  priority:'MEDIUM', status:'DONE',        project_id: projects[0].id, sprint_id: sprints[0].id, assignee_id: users[3].id, reporter_id: users[1].id, labels:['frontend','ux']      },
      { title:'Build Kanban drag and drop',      description:'Implement DnD board with column-based workflow.',       type:'STORY', priority:'HIGH',   status:'IN_PROGRESS', project_id: projects[0].id, sprint_id: sprints[1].id, assignee_id: users[2].id, reporter_id: users[0].id, labels:['frontend']           },
      { title:'Fix login page redirect bug',     description:'After login, users go to /undefined instead of /.',    type:'BUG',   priority:'URGENT', status:'IN_PROGRESS', project_id: projects[0].id, sprint_id: sprints[1].id, assignee_id: users[3].id, reporter_id: users[2].id, labels:['bug','auth']         },
      { title:'Add sprint velocity chart',       description:'Bar chart showing completed points per sprint.',        type:'TASK',  priority:'LOW',    status:'TODO',        project_id: projects[0].id, sprint_id: sprints[1].id, assignee_id: users[1].id, reporter_id: users[0].id, labels:['frontend']           },
      { title:'Implement push notifications',    description:'Firebase FCM integration for real-time notifications.', type:'STORY', priority:'MEDIUM', status:'TODO',        project_id: projects[1].id, sprint_id: sprints[2].id, assignee_id: users[3].id, reporter_id: users[1].id, labels:['backend','api']      },
      { title:'App onboarding screens',          description:'Create 4-step onboarding flow with animations.',        type:'TASK',  priority:'HIGH',   status:'REVIEW',      project_id: projects[1].id, sprint_id: sprints[2].id, assignee_id: users[1].id, reporter_id: users[1].id, labels:['ux','frontend']      },
      { title:'API rate limiting middleware',    description:'Add per-IP rate limiting with Redis.',                  type:'TASK',  priority:'HIGH',   status:'TODO',        project_id: projects[2].id, sprint_id: null,           assignee_id: users[2].id, reporter_id: users[0].id, labels:['backend','security'] },
      { title:'GraphQL schema design',           description:'Design the GraphQL schema for the new query API.',      type:'STORY', priority:'MEDIUM', status:'IN_PROGRESS', project_id: projects[2].id, sprint_id: null,           assignee_id: users[2].id, reporter_id: users[0].id, labels:['api','backend']      },
      { title:'Write API documentation',         description:'Swagger/OpenAPI docs for all v1 endpoints.',            type:'TASK',  priority:'LOW',    status:'TODO',        project_id: projects[2].id, sprint_id: null,           assignee_id: null,         reporter_id: users[1].id, labels:['docs']               },
    ];

    const issueIds = [];
    for (let i = 0; i < issueDefs.length; i++) {
      const def = issueDefs[i];
      const iid = uuidv4();
      issueIds.push(iid);
      await conn.execute(
        'INSERT INTO issues (id,title,description,type,priority,status,project_id,sprint_id,assignee_id,reporter_id,position,issue_num) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
        [iid, def.title, def.description, def.type, def.priority, def.status, def.project_id, def.sprint_id, def.assignee_id, def.reporter_id, (i+1)*100, (i+1)]
      );
      // Attach labels
      for (const lname of def.labels) {
        const lid = labelIds[def.project_id]?.[lname];
        if (lid) {
          await conn.execute('INSERT INTO issue_labels (issue_id,label_id) VALUES (?,?)', [iid, lid]);
        }
      }
    }
    console.log(`✅ Issues seeded (${issueDefs.length} issues)`);

    // Comments
    const commentDefs = [
      { issue_idx:2, author_idx:1, content:'Make sure to handle touch events for mobile drag as well.' },
      { issue_idx:2, author_idx:2, content:'Will use native drag events — no library needed, keeps bundle small.' },
      { issue_idx:3, author_idx:0, content:'This is blocking QA. High priority fix needed today.' },
      { issue_idx:6, author_idx:0, content:'Looks great! Minor tweak needed on step 3 transitions.' },
    ];
    for (const c of commentDefs) {
      await conn.execute(
        'INSERT INTO comments (id,content,issue_id,author_id) VALUES (?,?,?,?)',
        [uuidv4(), c.content, issueIds[c.issue_idx], users[c.author_idx].id]
      );
    }
    console.log('✅ Comments seeded');

    // Activities
    const actDefs = [
      { action:'created issue',    entity_type:'issue', idx:0, user_idx:0 },
      { action:'moved to DONE',    entity_type:'issue', idx:0, user_idx:2 },
      { action:'created issue',    entity_type:'issue', idx:6, user_idx:1 },
      { action:'started work on',  entity_type:'issue', idx:2, user_idx:2 },
      { action:'reported bug',     entity_type:'issue', idx:3, user_idx:3 },
      { action:'commented on',     entity_type:'issue', idx:6, user_idx:0 },
    ];
    for (const a of actDefs) {
      await conn.execute(
        'INSERT INTO activities (id,action,entity_type,entity_id,entity_name,user_id) VALUES (?,?,?,?,?,?)',
        [uuidv4(), a.action, a.entity_type, issueIds[a.idx], issueDefs[a.idx].title, users[a.user_idx].id]
      );
    }
    console.log('✅ Activity log seeded\n');

    console.log('═'.repeat(40));
    console.log('✅ Setup complete!\n');
    console.log('Demo accounts:');
    console.log('  superadmin@prosamyak.com / admin123 (Super Admin)');
    console.log('  priya@prosamyak.com      / admin123 (Project Admin)');
    // etc...
    console.log('\nNow run: npm run dev');
    console.log('Then open: http://localhost:5000\n');

  } catch (err) {
    console.error('\n❌ Setup failed:', err.message);
    if (err.code === 'ER_ACCESS_DENIED_ERROR') {
      console.error('   Wrong MySQL username/password in .env');
    } else if (err.code === 'ECONNREFUSED') {
      console.error('   MySQL is not running. Start it first.');
    }
    process.exit(1);
  } finally {
    if (conn) await conn.end();
  }
}

setup();

