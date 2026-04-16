// Script to add 25 team members via API
// Uses built-in fetch (Node 18+)

const BASE_URL = 'http://localhost:5000/api';

async function login() {
  const response = await fetch(`${BASE_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'admin@ProSamyak.io',
      password: 'admin123'
    })
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error);
  return data.token;
}

async function getProjects(token) {
  const response = await fetch(`${BASE_URL}/projects`, {
    headers: { 'Authorization': `Bearer ${token}` }
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error);
  return data.projects.map(p => p.id);
}

async function addUser(token, userData) {
  const response = await fetch(`${BASE_URL}/users`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    },
    body: JSON.stringify(userData)
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error);
  return data;
}

async function main() {
  try {
    console.log('Logging in as admin...');
    const token = await login();
    console.log('Login successful');

    console.log('Fetching projects...');
    const projectIds = await getProjects(token);
    console.log(`Found ${projectIds.length} projects`);

    // Generate 25 fake users
    const roles = ['DEVELOPER', 'MANAGER', 'ADMIN'];
    const names = [
      'Amit Kumar', 'Sneha Patel', 'Vikram Singh', 'Kavita Rao', 'Rajesh Gupta',
      'Meera Iyer', 'Sandeep Jain', 'Poonam Desai', 'Arun Nair', 'Divya Menon',
      'Karan Chopra', 'Nisha Agarwal', 'Ravi Sharma', 'Anjali Verma', 'Mohan Lal',
      'Sunita Bose', 'Prakash Tiwari', 'Rekha Kapoor', 'Suresh Reddy', 'Geeta Saxena',
      'Vivek Joshi', 'Madhuri Pandey', 'Ashok Yadav', 'Kiran Bhatia', 'Ramesh Kumar'
    ];

    for (let i = 0; i < 25; i++) {
      const name = names[i];
      const email = `${name.toLowerCase().replace(' ', '.')}@prosamyak.io`;
      const role = roles[i % roles.length];
      const userData = {
        name,
        email,
        password: 'password123',
        role,
        position: role === 'DEVELOPER' ? 'Software Engineer' : role === 'MANAGER' ? 'Project Manager' : 'Administrator',
        project_ids: projectIds // Add to all projects
      };

      console.log(`Adding user ${i+1}: ${name} (${role})`);
      await addUser(token, userData);
    }

    console.log('All 25 users added successfully!');
  } catch (err) {
    console.error('Error:', err.message);
  }
}

main();