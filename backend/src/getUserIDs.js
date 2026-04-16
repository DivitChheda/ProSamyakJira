// Script to get user IDs for adding IPs
const db = require('./config/db');

async function getUserIDs() {
  try {
    const [rows] = await db.execute('SELECT id, name, email FROM users ORDER BY name');
    console.log('User IDs:');
    rows.forEach(user => {
      console.log(`${user.name} (${user.email}): ${user.id}`);
    });
  } catch (err) {
    console.error('Error:', err.message);
  } finally {
    process.exit();
  }
}

getUserIDs();