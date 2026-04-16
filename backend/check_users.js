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
    const [rows] = await connection.execute('SELECT name, email, is_active FROM users');
    console.log('Users found:', rows.length);
    rows.forEach(r => console.log(`  ${r.name} | ${r.email} | active=${r.is_active}`));
  } catch(e) {
    console.error('Error:', e.message);
  } finally {
    await connection.end();
    process.exit(0);
  }
}

main();
