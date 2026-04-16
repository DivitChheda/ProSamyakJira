// Script to check all users in the MySQL database
const db = require('./config/db');

async function checkAllUsers() {
  try {
    const [rows] = await db.execute(
      'SELECT id, name, email, role, position, color, created_at FROM users ORDER BY created_at ASC'
    );
    console.log('All users:');
    console.table(rows);
  } catch (err) {
    console.error('Error fetching users:', err.message);
  } finally {
    process.exit();
  }
}

checkAllUsers();