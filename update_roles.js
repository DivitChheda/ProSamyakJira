require('dotenv').config({ path: './backend/.env' });
const db = require('./backend/src/config/db');

async function updateRoles() {
  try {
    const [result] = await db.execute("UPDATE users SET role = 'SUPER_ADMIN'");
    console.log(`Updated ${result.affectedRows} users to SUPER_ADMIN`);
    process.exit(0);
  } catch (err) {
    console.error('Error updating roles:', err);
    process.exit(1);
  }
}

updateRoles();
