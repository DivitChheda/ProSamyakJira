const mysql = require('mysql2/promise');

async function main() {
  const connection = await mysql.createConnection({
    host: 'localhost',
    port: 3306,
    user: 'root',
    password: 'admin123',
    database: 'prosamyak',
    connectTimeout: 5000
  });

  try {
    // 1. Add position column if missing
    try {
      await connection.execute("ALTER TABLE users ADD COLUMN position VARCHAR(100) DEFAULT NULL");
      console.log('✅ Added missing "position" column');
    } catch (e) {
      if (e.errno === 1060) console.log('ℹ️  "position" column already exists');
      else throw e;
    }

    // 2. Add password_history table if missing
    try {
      await connection.execute(`
        CREATE TABLE IF NOT EXISTS password_history (
          id INT AUTO_INCREMENT PRIMARY KEY,
          user_id VARCHAR(36) NOT NULL,
          changed_by VARCHAR(36) NOT NULL,
          password_preview VARCHAR(10),
          changed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
      `);
      console.log('✅ password_history table ensured');
    } catch (e) {
      console.log('ℹ️  password_history issue:', e.message);
    }

    // 3. Fix roles: lowercase -> uppercase
    const roleMap = {
      'superadmin': 'SUPER_ADMIN',
      'admin': 'ADMIN',
      'developer': 'DEVELOPER',
      'manager': 'MANAGER',
      'tester': 'TESTER',
      'standard': 'STANDARD'
    };

    for (const [lower, upper] of Object.entries(roleMap)) {
      const [result] = await connection.execute(
        'UPDATE users SET role = ? WHERE role = ?',
        [upper, lower]
      );
      if (result.affectedRows > 0) {
        console.log(`✅ Updated ${result.affectedRows} users: "${lower}" → "${upper}"`);
      }
    }

    // 4. Verify
    const [rows] = await connection.execute('SELECT name, email, role, is_active FROM users ORDER BY created_at');
    console.log('\n📋 Current users:');
    rows.forEach(r => console.log(`  ${r.name.padEnd(15)} | ${r.email.padEnd(28)} | ${r.role.padEnd(12)} | active=${r.is_active}`));

  } catch (e) {
    console.error('Error:', e.message);
  } finally {
    await connection.end();
    process.exit(0);
  }
}

main();
