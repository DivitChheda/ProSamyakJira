// Script to ensure only Arjun Mehta has ADMIN role
const db = require('./config/db');

async function fixAdminRoles() {
  try {
    // Update all ADMIN users except Arjun Mehta to DEVELOPER
    const [result] = await db.execute(
      "UPDATE users SET role = 'DEVELOPER' WHERE role = 'ADMIN' AND email != 'admin@prosamyak.io'"
    );
    console.log(`Updated ${result.affectedRows} users from ADMIN to DEVELOPER`);

    // Verify the change
    const [rows] = await db.execute(
      "SELECT name, email, role FROM users WHERE role = 'ADMIN'"
    );
    console.log('Current ADMIN users:');
    console.table(rows);
  } catch (err) {
    console.error('Error:', err.message);
  } finally {
    process.exit();
  }
}

fixAdminRoles();