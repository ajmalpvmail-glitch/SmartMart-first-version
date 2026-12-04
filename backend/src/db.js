const mysql = require('mysql2/promise');
const { SecretsManagerClient, GetSecretValueCommand } = require('@aws-sdk/client-secrets-manager');

let pool;

// Uses Secrets Manager when DB_SECRET_ID is set (AWS); otherwise plain env vars (local).
async function getPool() {
  if (pool) return pool;
  let cfg = {
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'smartmart',
  };
  if (process.env.DB_SECRET_ID) {
    const sm = new SecretsManagerClient({ region: process.env.AWS_REGION || 'ap-south-1' });
    const out = await sm.send(new GetSecretValueCommand({ SecretId: process.env.DB_SECRET_ID }));
    const s = JSON.parse(out.SecretString);
    cfg = {
      host: s.host || process.env.DB_HOST,
      user: s.username,
      password: s.password,
      database: s.dbname || cfg.database,
    };
  }
  pool = mysql.createPool({ ...cfg, waitForConnections: true, connectionLimit: 10, decimalNumbers: true, allowPublicKeyRetrieval: true });
  return pool;
}

module.exports = { getPool };