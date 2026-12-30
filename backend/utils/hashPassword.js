const bcrypt = require('bcrypt');

async function main() {
  const password = process.argv[2] || 'Admin@123';
  const hash = await bcrypt.hash(password, 10);
  console.log(`Password: ${password}`);
  console.log(`Bcrypt Hash: ${hash}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
