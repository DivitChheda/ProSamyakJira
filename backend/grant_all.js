const db = require('./src/config/db');

async function grantAll() {
  try {
    // 1. Update all users to SUPER_ADMIN
    await db.execute("UPDATE users SET role = 'SUPER_ADMIN'");
    console.log("All users set to SUPER_ADMIN");

    // 2. Fetch all user IDs and project IDs
    const [users] = await db.execute("SELECT id FROM users");
    const [projects] = await db.execute("SELECT id FROM projects");

    console.log(`Granting access for ${users.length} users to ${projects.length} projects...`);

    // 3. Insert into project_members
    for (const u of users) {
      for (const p of projects) {
        await db.execute(
          "INSERT IGNORE INTO project_members (project_id, user_id, role) VALUES (?, ?, 'ADMIN')",
          [p.id, u.id]
        );
      }
    }
    console.log("All users granted ADMIN access to all projects");
    process.exit(0);
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
}

grantAll();
