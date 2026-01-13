const { Pool } = require('pg');

const pool = new Pool({
  connectionString: process.env.PG_CONNECTION_STRING,
});

pool.on('connect', () => {
  console.log('🟢 Conectado ao PostgreSQL');
});

pool.on('error', (err) => {
  console.error('🔴 Erro no PostgreSQL', err);
  process.exit(1);
});

module.exports = { pool };
