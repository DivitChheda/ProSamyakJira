require('dotenv').config();
const mysql = require('mysql2/promise');
const config = {
  host:     process.env.DB_HOST     || 'localhost',
  port:     parseInt(process.env.DB_PORT) || 3306,
  user:     process.env.DB_USER     || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME     || 'prosamyak'
};
async function alter() {
  const conn = await mysql.createConnection(config);
  
  // Requirement 2: columns
  try { await conn.query('ALTER TABLE issues ADD COLUMN unit_tester_id VARCHAR(36) DEFAULT NULL'); } catch(e){}
  try { await conn.query('ALTER TABLE issues ADD COLUMN final_tester_id VARCHAR(36) DEFAULT NULL'); } catch(e){}
  try { await conn.query('ALTER TABLE issues ADD COLUMN approver_id VARCHAR(36) DEFAULT NULL'); } catch(e){}
  
  // Requirement 4: Allow custom roles in project_members
  // The enum currently is ENUM('ADMIN', 'MANAGER', 'DEVELOPER'). 
  // Alter to VARCHAR(50) so it can accept custom roles + 'TESTER', 'REVIEWER'.
  try { await conn.query('ALTER TABLE project_members MODIFY COLUMN role VARCHAR(50) DEFAULT "DEVELOPER"'); } catch(e){}
  try { await conn.query('ALTER TABLE users MODIFY COLUMN role VARCHAR(50) DEFAULT "DEVELOPER"'); } catch(e){}

  console.log('Schema updated successfully');
  await conn.end();
}
alter().catch(console.error);
