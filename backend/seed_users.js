const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');

const users = [
  { email: 'shital.d@esamyak.in', role: 'admin', password: 'shital@1', name: 'Shital D' },
  { email: 'chanchal.d@esamyak.in', role: 'superadmin', password: 'chanchal@2', name: 'Chanchal D' },
  { email: 'virendra.t@esamyak.in', role: 'admin', password: 'virendra@3', name: 'Virendra T' },
  { email: 'dipti.m@esamyak.in', role: 'admin', password: 'dipti@4', name: 'Dipti M' },
  { email: 'mahesh.g@esamyak.in', role: 'developer', password: 'mahesh@5', name: 'Mahesh G' },
  { email: 'kunal.s@esamyak.in', role: 'developer', password: 'kunal@6', name: 'Kunal S' },
  { email: 'bhavesh.b@esamyak.in', role: 'admin', password: 'bhavesh@7', name: 'Bhavesh B' },
  { email: 'harshit.m@esamyak.in', role: 'developer', password: 'harshit@8', name: 'Harshit M' },
  { email: 'prathmesh.s@esamyak.in', role: 'developer', password: 'prathmesh@9', name: 'Prathmesh S' },
  { email: 'tushar.c@esamyak.in', role: 'developer', password: 'tushar@10', name: 'Tushar C' },
  { email: 'dipanshu.b@esamyak.in', role: 'developer', password: 'dipanshu@11', name: 'Dipanshu B' },
  { email: 'jatin.j@esamyak.in', role: 'developer', password: 'jatin@12', name: 'Jatin J' },
  { email: 'ujwal.p@esamyak.in', role: 'developer', password: 'ujwal@13', name: 'Ujwal P' },
  { email: 'nishant.g@esamyak.in', role: 'developer', password: 'nishant@14', name: 'Nishant G' },
  { email: 'yash.p@esamyak.in', role: 'developer', password: 'yash@15', name: 'Yash P' },
  { email: 'rahul.p@esamyak.in', role: 'developer', password: 'rahul@16', name: 'Rahul P' },
  { email: 'tech@esamyak.in', role: 'admin', password: 'tech@17', name: 'Tech' },
  { email: 'rupesh.b@esamyak.in', role: 'developer', password: 'rupesh@18', name: 'Rupesh B' },
  { email: 'amol.c@esamyak.in', role: 'developer', password: 'amol@19', name: 'Amol C' },
  { email: 'jinendra.j@esamyak.in', role: 'developer', password: 'jinendra@20', name: 'Jinendra J' },
];

// Generate a random color for each user
function randomColor() {
  const colors = [
    '#FF6B6B', '#4ECDC4', '#45B7D1', '#96CEB4', '#FFEAA7',
    '#DDA0DD', '#98D8C8', '#F7DC6F', '#BB8FCE', '#85C1E9',
    '#F8C471', '#82E0AA', '#F1948A', '#AED6F1', '#D7BDE2',
    '#A3E4D7', '#FAD7A0', '#A9CCE3', '#D5F5E3', '#FADBD8'
  ];
  return colors[Math.floor(Math.random() * colors.length)];
}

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
    // First, clear old users
    await connection.execute('DELETE FROM users');
    console.log('Cleared existing users.\n');

    for (const u of users) {
      const id = uuidv4();
      const hash = await bcrypt.hash(u.password, 10);
      const color = randomColor();

      await connection.execute(
        'INSERT INTO users (id, name, email, password, role, color, is_active) VALUES (?, ?, ?, ?, ?, ?, 1)',
        [id, u.name, u.email, hash, u.role, color]
      );
      console.log(`  ✅ Added: ${u.name} (${u.email}) [${u.role}]`);
    }

    console.log(`\n🎉 All ${users.length} users added successfully!`);
  } catch (e) {
    console.error('Error:', e.message);
  } finally {
    await connection.end();
    process.exit(0);
  }
}

main();
