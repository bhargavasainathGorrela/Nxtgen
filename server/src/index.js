// server/src/index.js
require('dotenv').config();
const express = require('express');
const { Pool } = require('pg');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json());

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL is required. Add your Neon connection string to server/.env.');
}

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
pool.on('error', (err) => console.error('Unexpected Neon database error:', err));

async function initializeDatabase() {
  await pool.query(`
    CREATE EXTENSION IF NOT EXISTS pgcrypto;
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      username VARCHAR(255) NOT NULL UNIQUE,
      password_hash TEXT NOT NULL
    );
    ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash TEXT;
    DO $migration$
    BEGIN
      IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = current_schema()
          AND table_name = 'users'
          AND column_name = 'password'
      ) THEN
        EXECUTE 'UPDATE users SET password_hash = crypt(password, gen_salt(''bf'')) WHERE password_hash IS NULL';
        EXECUTE 'UPDATE users SET password = NULL';
        ALTER TABLE users ALTER COLUMN password DROP NOT NULL;
      END IF;
    END;
    $migration$;
    ALTER TABLE users ALTER COLUMN password_hash SET NOT NULL;
    CREATE TABLE IF NOT EXISTS accounts (
      id SERIAL,
      code VARCHAR(100) PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      doorno VARCHAR(255),
      street VARCHAR(255),
      area VARCHAR(255),
      city VARCHAR(255),
      state VARCHAR(100),
      gstin VARCHAR(15),
      phone VARCHAR(100),
      cell VARCHAR(100),
      mailid VARCHAR(255),
      active BOOLEAN NOT NULL DEFAULT TRUE,
      showin INTEGER NOT NULL
    );
    ALTER TABLE accounts ADD COLUMN IF NOT EXISTS id SERIAL;
    ALTER TABLE accounts ADD COLUMN IF NOT EXISTS state VARCHAR(100);
    ALTER TABLE accounts ADD COLUMN IF NOT EXISTS gstin VARCHAR(15);
    CREATE UNIQUE INDEX IF NOT EXISTS uq_accounts_id ON accounts(id);
    CREATE SEQUENCE IF NOT EXISTS account_code_seq;
    SELECT setval(
      'account_code_seq',
      GREATEST(
        COALESCE((SELECT MAX(code::bigint) FROM accounts WHERE code ~ '^[0-9]{1,10}$'), 0),
        (SELECT last_value FROM account_code_seq),
        1
      ),
      (SELECT is_called FROM account_code_seq) OR
        COALESCE((SELECT MAX(code::bigint) FROM accounts WHERE code ~ '^[0-9]{1,10}$'), 0) > 0
    );
    CREATE TABLE IF NOT EXISTS items (
      code VARCHAR(50) PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      active BOOLEAN NOT NULL DEFAULT TRUE,
      packing VARCHAR(100),
      units VARCHAR(50),
      company VARCHAR(150),
      hsncode VARCHAR(50),
      drugform VARCHAR(100),
      shortname VARCHAR(255),
      boxpack VARCHAR(50),
      casepack VARCHAR(50),
      schedule VARCHAR(50),
      rackno VARCHAR(50),
      category VARCHAR(100)
    );
    ALTER TABLE items ALTER COLUMN name TYPE VARCHAR(255);
    ALTER TABLE items ADD COLUMN IF NOT EXISTS shortname VARCHAR(255);
    ALTER TABLE items ADD COLUMN IF NOT EXISTS boxpack VARCHAR(50);
    ALTER TABLE items ADD COLUMN IF NOT EXISTS casepack VARCHAR(50);
    ALTER TABLE items ADD COLUMN IF NOT EXISTS schedule VARCHAR(50);
    ALTER TABLE items ADD COLUMN IF NOT EXISTS rackno VARCHAR(50);
    ALTER TABLE items ADD COLUMN IF NOT EXISTS category VARCHAR(100);
    CREATE TABLE IF NOT EXISTS stocktransactions (
      id SERIAL PRIMARY KEY,
      transactiontype VARCHAR(20) NOT NULL,
      invoiceno VARCHAR(50) NOT NULL,
      feedno VARCHAR(50) NOT NULL,
      accountcode VARCHAR(50) NOT NULL,
      name VARCHAR(255) NOT NULL,
      doorno VARCHAR(100),
      street VARCHAR(200),
      area VARCHAR(100),
      city VARCHAR(100),
      phone VARCHAR(20),
      cell VARCHAR(20),
      mailid VARCHAR(150),
      billtype VARCHAR(10) NOT NULL,
      discountpercent DECIMAL(9,4) NOT NULL DEFAULT 0,
      discountamount DECIMAL(18,2) NOT NULL DEFAULT 0,
      schemeamount DECIMAL(18,2) NOT NULL DEFAULT 0,
      cgst DECIMAL(18,2) NOT NULL DEFAULT 0,
      sgst DECIMAL(18,2) NOT NULL DEFAULT 0,
      totalgst DECIMAL(18,2) NOT NULL DEFAULT 0,
      gross DECIMAL(18,2) NOT NULL DEFAULT 0,
      netamount DECIMAL(18,2) NOT NULL DEFAULT 0,
      createdat TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT uq_stocktransactions_invoice UNIQUE (transactiontype, invoiceno),
      CONSTRAINT uq_stocktransactions_feed UNIQUE (transactiontype, feedno)
    );
    ALTER TABLE stocktransactions ALTER COLUMN name TYPE VARCHAR(255);
    CREATE TABLE IF NOT EXISTS stocktransactionlines (
      id SERIAL PRIMARY KEY,
      transactionid INTEGER NOT NULL REFERENCES stocktransactions(id) ON DELETE CASCADE,
      itemcode VARCHAR(50) NOT NULL,
      itemname VARCHAR(255) NOT NULL,
      price DECIMAL(18,4) NOT NULL,
      qty DECIMAL(18,4) NOT NULL,
      free DECIMAL(18,4) NOT NULL DEFAULT 0,
      expyear SMALLINT,
      expmonth SMALLINT,
      amount DECIMAL(18,2) NOT NULL
    );
    ALTER TABLE stocktransactionlines ALTER COLUMN itemname TYPE VARCHAR(255);
    CREATE INDEX IF NOT EXISTS ix_stocktransactionlines_transactionid
      ON stocktransactionlines(transactionid);
    CREATE TABLE IF NOT EXISTS stocktransactionnumbercounters (
      counterkey VARCHAR(40) PRIMARY KEY,
      lastvalue BIGINT NOT NULL
    );
    INSERT INTO stocktransactionnumbercounters (counterkey, lastvalue)
    VALUES
      ('sale-invoice', 0), ('sale-feed', 0),
      ('purchase-invoice', 0), ('purchase-feed', 0),
      ('saleReturn-invoice', 0), ('saleReturn-feed', 0),
      ('purchaseReturn-invoice', 0), ('purchaseReturn-feed', 0)
    ON CONFLICT (counterkey) DO NOTHING;
  `);
  console.log('Connected to Neon PostgreSQL');
}

function isUniqueViolation(err) {
  return err.code === '23505';
}

// --- showin string <-> integer mapping ---
const SHOWIN_TO_INT = { customer: 1, supplier: 2, both: 3 };
const SHOWIN_FROM_INT = { 1: 'customer', 2: 'supplier', 3: 'both' };

function showinToInt(value) {
  const v = String(value || '').trim().toLowerCase();
  const normalized = v === 'suplier' ? 'supplier' : v;   // accept legacy typo
  return SHOWIN_TO_INT[normalized];                       // undefined if invalid
}
function showinFromInt(value) {
  return SHOWIN_FROM_INT[Number(value)] || String(value ?? '');
}

// Login endpoint
app.post('/api/login', async (req, res) => {
  const { username, password } = req.body;
  try {
    const result = await pool.query(
      `SELECT id, username FROM users
       WHERE username = $1 AND password_hash = crypt($2, password_hash)
       LIMIT 1`,
      [username, password]
    );
    if (result.rows.length === 1) {
      // In production return a signed JWT or session token
      res.json({ success: true, user: result.rows[0] });
    } else {
      res.status(401).json({ success: false, message: 'Invalid credentials' });
    }
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

function getAccountValues(body = {}, allowLegacyCode = false) {
  const { code, name, doorno, street, area, city, state, gstin, phone, cell, mailid, active, showin } = body;
  if (!String(code || '').trim() || !String(name || '').trim()) {
    return { error: 'Code and name are required.' };
  }
  const normalizedCode = String(code).trim();
  if (!allowLegacyCode && !/^\d{1,10}$/.test(normalizedCode)) {
    return { error: 'Code must contain 1 to 10 digits.' };
  }
  if (String(name).trim().length > 255) {
    return { error: 'Name must be 255 characters or fewer.' };
  }
  if (String(gstin || '').trim().length > 15) {
    return { error: 'GSTIN must be 15 characters or fewer.' };
  }
  if (String(state || '').trim().length > 100) {
    return { error: 'State must be 100 characters or fewer.' };
  }
  const showinInt = showinToInt(showin);
  if (showinInt === undefined) {
    return { error: 'Show in must be customer, supplier, or both.' };
  }
  return {
    values: {
      code: normalizedCode,
      name: String(name).trim(),
      doorno: String(doorno || '').trim(),
      street: String(street || '').trim(),
      area: String(area || '').trim(),
      city: String(city || '').trim(),
      state: String(state || '').trim(),
      gstin: String(gstin || '').trim().toUpperCase(),
      phone: String(phone || '').trim(),
      cell: String(cell || '').trim(),
      mailid: String(mailid || '').trim(),
      active: Boolean(active),
      showin: showinInt                       // INT — matches the column
    }
  };
}

app.get('/api/accounts/next-code', async (req, res) => {
  try {
    while (true) {
      const nextResult = await pool.query("SELECT nextval('account_code_seq') AS code");
      const code = String(nextResult.rows[0].code);
      if (!/^\d{1,10}$/.test(code)) {
        return res.status(409).json({ message: 'No account codes are available.' });
      }
      const existing = await pool.query(
        'SELECT 1 FROM accounts WHERE code = $1 LIMIT 1',
        [code]
      );
      if (existing.rowCount === 0) return res.json({ code });
    }
  } catch (err) {
    console.error('Unable to generate a customer/supplier code:', err);
    res.status(500).json({ message: 'Unable to generate a customer/supplier code.' });
  }
});

app.get('/api/accounts', async (req, res) => {
  try {
    const search = String(req.query.search || '').trim();
    const result = await pool.query(`
      SELECT id, code, name, doorno, street, area, city, state, gstin, phone, cell, mailid, active, showin
      FROM accounts
      WHERE showin IN (1, 2, 3)
        AND (
          code ILIKE $1 OR name ILIKE $1
        )
      ORDER BY name, code
      LIMIT 250
    `, [`%${search}%`]);
    const accounts = result.rows.map(row => ({
      ...row,
      showin: showinFromInt(row.showin)          // 'customer' | 'supplier' | 'both'
    }));
    res.json({ accounts });
  } catch (err) {
    console.error('Unable to find customer/supplier accounts:', err);
    res.status(500).json({ message: 'Unable to find customer/supplier accounts.' });
  }
});

app.get('/api/accounts/summary', async (req, res) => {
  try {
    const [countsResult, recentAccountsResult] = await Promise.all([
      pool.query(`
        SELECT
          COUNT(*) FILTER (WHERE showin IN (1, 3)) AS customers,
          COUNT(*) FILTER (WHERE showin IN (2, 3)) AS suppliers
        FROM accounts
      `),
      pool.query(`
        SELECT id, code, name, area, city, state, phone, cell, showin
        FROM accounts
        ORDER BY id DESC
        LIMIT 5
      `)
    ]);
    const counts = countsResult.rows[0];
    res.json({
      counts: {
        customers: Number(counts.customers),
        suppliers: Number(counts.suppliers)
      },
      recentAccounts: recentAccountsResult.rows.map(row => ({
        ...row,
        showin: showinFromInt(row.showin)
      }))
    });
  } catch (err) {
    console.error('Unable to load the customer/supplier dashboard summary:', err);
    res.status(500).json({ message: 'Unable to load the customer/supplier dashboard summary.' });
  }
});

app.get('/api/accounts/report', async (req, res) => {
  const type = String(req.query.type || '');
  if (!['customer', 'supplier'].includes(type)) {
    return res.status(400).json({ message: 'A valid account report type is required.' });
  }

  const showinValues = type === 'customer' ? [1, 3] : [2, 3];
  try {
    const result = await pool.query(`
      SELECT id, code, name, doorno, street, area, city, state, gstin,
        phone, cell, mailid, active, showin
      FROM accounts
      WHERE showin = ANY($1::INTEGER[])
      ORDER BY name, code
    `, [showinValues]);
    res.json({
      accounts: result.rows.map(row => ({
        ...row,
        showin: showinFromInt(row.showin)
      }))
    });
  } catch (err) {
    console.error('Unable to load the customer/supplier report:', err);
    res.status(500).json({ message: 'Unable to load the customer/supplier report.' });
  }
});

const accountReportColumns = [
  'id', 'code', 'name', 'doorno', 'street', 'area', 'city', 'state',
  'gstin', 'phone', 'cell', 'mailid', 'active', 'showin'
];
const accountReportColumnPattern = `(?:${accountReportColumns.join('|')})`;
const accountReportLiteralPattern = `(?:'(?:''|[^'\\\\])*'|-?\\d+(?:\\.\\d+)?|TRUE|FALSE|NULL)`;
const accountReportConditionPattern = `(?:${accountReportColumnPattern}\\s+IS\\s+(?:NOT\\s+)?NULL|${accountReportColumnPattern}\\s+(?:=|<>|!=|<=|>=|<|>|ILIKE|LIKE)\\s+${accountReportLiteralPattern}|${accountReportColumnPattern}\\s+IN\\s*\\(${accountReportLiteralPattern}(?:\\s*,\\s*${accountReportLiteralPattern})*\\))`;
const accountReportWherePattern = `${accountReportConditionPattern}(?:\\s+(?:AND|OR)\\s+${accountReportConditionPattern})*`;
const accountReportFieldPattern = `${accountReportColumnPattern}(?:\\s+AS\\s+[a-z_][a-z0-9_]*)?`;
const accountReportSelectPattern = `(?:\\*|${accountReportFieldPattern}(?:\\s*,\\s*${accountReportFieldPattern})*)`;
const accountReportOrderPattern = `${accountReportColumnPattern}(?:\\s+(?:ASC|DESC))?(?:\\s*,\\s*${accountReportColumnPattern}(?:\\s+(?:ASC|DESC))?)*`;
const accountReportQueryPattern = new RegExp(
  `^SELECT\\s+(${accountReportSelectPattern})\\s+FROM\\s+accounts(?:\\s+WHERE\\s+(${accountReportWherePattern}))?(?:\\s+ORDER\\s+BY\\s+(${accountReportOrderPattern}))?(?:\\s+LIMIT\\s+([1-9]\\d{0,3}))?$`,
  'i'
);

function getValidatedAccountReportQuery(query) {
  if (typeof query !== 'string' || query.length > 5000) return null;
  const normalizedQuery = query.trim().replace(/\s+/g, ' ');
  return accountReportQueryPattern.test(normalizedQuery) ? normalizedQuery : null;
}

app.post('/api/accounts/report', async (req, res) => {
  const type = String(req.query.type || '');
  if (!['customer', 'supplier'].includes(type)) {
    return res.status(400).json({ message: 'A valid account report type is required.' });
  }
  const query = getValidatedAccountReportQuery(req.body?.query);
  if (!query) {
    return res.status(400).json({
      message: 'Use a single SELECT query on accounts with the available account columns.'
    });
  }

  const showinValues = type === 'customer' ? [1, 3] : [2, 3];
  const scopedQuery = query.replace(
    /\bFROM\s+accounts\b/i,
    'FROM (SELECT * FROM accounts WHERE showin = ANY($1::INTEGER[])) AS accounts'
  );
  try {
    const result = await pool.query(scopedQuery, [showinValues]);
    res.json({
      accounts: result.rows.map(row => ({
        ...row,
        ...(row.showin === undefined ? {} : { showin: showinFromInt(row.showin) })
      }))
    });
  } catch (err) {
    console.error('Unable to run the customized customer/supplier report:', err);
    res.status(500).json({ message: 'Unable to run the customized account report.' });
  }
});

app.post('/api/accounts', async (req, res) => {
  const parsed = getAccountValues(req.body);
  if (parsed.error) return res.status(400).json({ message: parsed.error });
  try {
    const { code, name, doorno, street, area, city, state, gstin, phone, cell, mailid, active, showin } = parsed.values;
    const result = await pool.query(`
      INSERT INTO accounts (code, name, doorno, street, area, city, state, gstin, phone, cell, mailid, active, showin)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
      RETURNING id, code, name, doorno, street, area, city, state, gstin, phone, cell, mailid, active, showin
    `, [code, name, doorno, street, area, city, state, gstin, phone, cell, mailid, active, showin]);
    const row = result.rows[0];
    res.status(201).json({
      account: { ...row, showin: showinFromInt(row.showin) }
    });
  } catch (err) {
    console.error('Unable to add customer/supplier account:', err);
    if (isUniqueViolation(err)) {
      return res.status(409).json({ message: 'An account with this code already exists.' });
    }
    res.status(500).json({ message: 'Unable to add customer/supplier account.' });
  }
});

app.put('/api/accounts/:code', async (req, res) => {
  const parsed = getAccountValues({ ...req.body, code: req.params.code }, true);
  if (parsed.error) return res.status(400).json({ message: parsed.error });
  try {
    const { code, name, doorno, street, area, city, state, gstin, phone, cell, mailid, active, showin } = parsed.values;
    const result = await pool.query(`
      UPDATE accounts
      SET name = $2, doorno = $3, street = $4, area = $5, city = $6,
          state = $7, gstin = $8, phone = $9, cell = $10, mailid = $11,
          active = $12, showin = $13
      WHERE code = $1
      RETURNING id, code, name, doorno, street, area, city, state, gstin, phone, cell, mailid, active, showin
    `, [code, name, doorno, street, area, city, state, gstin, phone, cell, mailid, active, showin]);
    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'Customer/supplier account not found.' });
    }
    const row = result.rows[0];
    res.json({
      account: { ...row, showin: showinFromInt(row.showin) }
    });
  } catch (err) {
    console.error('Unable to update customer/supplier account:', err);
    res.status(500).json({ message: 'Unable to update customer/supplier account.' });
  }
});

app.delete('/api/accounts/:code', async (req, res) => {
  try {
    const result = await pool.query('DELETE FROM accounts WHERE code = $1', [req.params.code]);
    if (result.rowCount === 0) {
      return res.status(404).json({ message: 'Customer/supplier account not found.' });
    }
    res.json({ success: true });
  } catch (err) {
    console.error('Unable to remove customer/supplier account:', err);
    res.status(500).json({ message: 'Unable to remove customer/supplier account.' });
  }
});

function getItemValues(body = {}) {
  const {
    code, name, active, shortName, boxPack, casePack, packing, units,
    schedule, rackNo, company, drugForm, hsnCode, category
  } =
    body && typeof body === 'object' ? body : {};
  if (!String(code || '').trim() || !String(name || '').trim()) {
    return { error: 'Code and name are required.' };
  }

  const values = {
    code: String(code).trim(),
    name: String(name).trim(),
    active: active === undefined ? true : active,
    shortName: shortName,
    boxPack: boxPack,
    casePack: casePack,
    packing: packing,
    units: units,
    schedule: schedule,
    rackNo: rackNo,
    company: company,
    hsnCode: hsnCode,
    drugForm: drugForm,
    category: category
  };
  const limits = {
    code: 50, name: 255, shortName: 255, boxPack: 50, casePack: 50,
    packing: 100, units: 50, schedule: 50, rackNo: 50, company: 150,
    drugForm: 100, hsnCode: 50, category: 100
  };
  for (const [field, limit] of Object.entries(limits)) {
    if (values[field] !== undefined && values[field] !== null) {
      values[field] = String(values[field]).trim();
      if (values[field].length > limit) {
        return { error: `${field} must be ${limit} characters or fewer.` };
      }
      if (!values[field] && field !== 'code' && field !== 'name') {
        values[field] = null;
      }
    } else if (field !== 'code' && field !== 'name') {
      values[field] = null;
    }
  }
  if (typeof values.active !== 'boolean') {
    return { error: 'Active must be true or false.' };
  }
  return { values };
}

app.get('/api/items/next-code', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT (COALESCE(MAX(code::numeric) FILTER (WHERE code ~ '^[0-9]+$'), 0) + 1)::text AS code
      FROM items
    `);
    res.json({ code: result.rows[0].code });
  } catch (err) {
    console.error('Unable to generate an item code:', err);
    res.status(500).json({ message: 'Unable to generate an item code.' });
  }
});

app.get('/api/items', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT code, name, active, shortname AS "shortName",
        boxpack AS "boxPack", casepack AS "casePack", packing, units,
        schedule, rackno AS "rackNo", company, drugform AS "drugForm",
        hsncode AS "hsnCode", category
      FROM items
      WHERE code ILIKE $1 OR name ILIKE $1
      ORDER BY name, code
      LIMIT 250
    `, [`%${String(req.query.search || '').trim()}%`]);
    res.json({ items: result.rows });
  } catch (err) {
    console.error('Unable to find items:', err);
    res.status(500).json({ message: 'Unable to find items.' });
  }
});

app.post('/api/items', async (req, res) => {
  const parsed = getItemValues(req.body);
  if (parsed.error) return res.status(400).json({ message: parsed.error });
  try {
    const {
      code, name, active, shortName, boxPack, casePack, packing, units,
      schedule, rackNo, company, drugForm, hsnCode, category
    } = parsed.values;
    const result = await pool.query(`
      INSERT INTO items
        (code, name, active, shortname, boxpack, casepack, packing, units,
         schedule, rackno, company, drugform, hsncode, category)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
      RETURNING code, name, active, shortname AS "shortName",
        boxpack AS "boxPack", casepack AS "casePack", packing, units,
        schedule, rackno AS "rackNo", company, drugform AS "drugForm",
        hsncode AS "hsnCode", category
    `, [code, name, active, shortName, boxPack, casePack, packing, units,
      schedule, rackNo, company, drugForm, hsnCode, category]);
    res.status(201).json({ item: result.rows[0] });
  } catch (err) {
    console.error('Unable to add item:', err);
    if (isUniqueViolation(err)) {
      return res.status(409).json({ message: 'An item with this code already exists. Click Add to generate another code.' });
    }
    res.status(500).json({ message: 'Unable to add item.' });
  }
});

app.put('/api/items/:code', async (req, res) => {
  const parsed = getItemValues({ ...req.body, code: req.params.code });
  if (parsed.error) return res.status(400).json({ message: parsed.error });
  try {
    const {
      code, name, active, shortName, boxPack, casePack, packing, units,
      schedule, rackNo, company, drugForm, hsnCode, category
    } = parsed.values;
    const result = await pool.query(`
      UPDATE items
      SET name = $2, active = $3, shortname = $4, boxpack = $5, casepack = $6,
          packing = $7, units = $8, schedule = $9, rackno = $10, company = $11,
          drugform = $12, hsncode = $13, category = $14
      WHERE code = $1
      RETURNING code, name, active, shortname AS "shortName",
        boxpack AS "boxPack", casepack AS "casePack", packing, units,
        schedule, rackno AS "rackNo", company, drugform AS "drugForm",
        hsncode AS "hsnCode", category
    `, [code, name, active, shortName, boxPack, casePack, packing, units,
      schedule, rackNo, company, drugForm, hsnCode, category]);
    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'Item not found.' });
    }
    res.json({ item: result.rows[0] });
  } catch (err) {
    console.error('Unable to update item:', err);
    res.status(500).json({ message: 'Unable to update item.' });
  }
});

app.delete('/api/items/:code', async (req, res) => {
  try {
    const result = await pool.query('DELETE FROM items WHERE code = $1', [req.params.code]);
    if (result.rowCount === 0) {
      return res.status(404).json({ message: 'Item not found.' });
    }
    res.json({ success: true });
  } catch (err) {
    console.error('Unable to remove item:', err);
    res.status(500).json({ message: 'Unable to remove item.' });
  }
});

const transactionTypes = {
  sale: { invoicePrefix: 'S', feedPrefix: 'SF', showin: [1, 3] },
  purchase: { invoicePrefix: 'P', feedPrefix: 'PF', showin: [2, 3] },
  saleReturn: { invoicePrefix: 'SR', feedPrefix: 'SRF', showin: [1, 3] },
  purchaseReturn: { invoicePrefix: 'PR', feedPrefix: 'PRF', showin: [2, 3] }
};

function getTransactionType(type) {
  return Object.prototype.hasOwnProperty.call(transactionTypes, type)
    ? transactionTypes[type]
    : null;
}

function nextDisplayNumber(prefix, value) {
  return `${prefix}-${String(value).padStart(6, '0')}`;
}

async function reserveCounter(client, counterKey) {
  const result = await client.query(`
    UPDATE stocktransactionnumbercounters
    SET lastvalue = lastvalue + 1
    WHERE counterkey = $1
    RETURNING lastvalue
  `, [counterKey]);
  if (!result.rows.length) {
    throw new Error(`Transaction number counter ${counterKey} is missing.`);
  }
  return result.rows[0].lastvalue;
}

async function reserveTransactionNumbers(type) {
  const config = getTransactionType(type);
  if (!config) throw new Error('Invalid transaction type.');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const invoiceValue = await reserveCounter(client, `${type}-invoice`);
    const feedValue = await reserveCounter(client, `${type}-feed`);
    await client.query('COMMIT');
    return {
      invoiceNo: nextDisplayNumber(config.invoicePrefix, invoiceValue),
      feedNo: nextDisplayNumber(config.feedPrefix, feedValue)
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

function parseTransactionValues(body = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { error: 'Transaction details are required.' };
  }
  const accountCode = String(body.accountCode || '').trim();
  const invoiceNo = String(body.invoiceNo || '').trim();
  const feedNo = String(body.feedNo || '').trim();
  const billType = String(body.billType || '').trim().toLowerCase();
  if (!accountCode || !invoiceNo || !feedNo) {
    return { error: 'Account, invoice number, and feed number are required.' };
  }
  if (accountCode.length > 50 || invoiceNo.length > 50 || feedNo.length > 50) {
    return { error: 'Account and transaction numbers must be 50 characters or fewer.' };
  }
  if (!['cash', 'credit', 'upi'].includes(billType)) {
    return { error: 'Bill type must be cash, credit, or upi.' };
  }

  const numberFields = [
    ['discountPercent', 'Discount percent'],
    ['discountAmount', 'Discount amount'],
    ['schemeAmount', 'Scheme amount'],
    ['cgst', 'CGST'],
    ['sgst', 'SGST']
  ];
  const totals = {};
  for (const [field, label] of numberFields) {
    const value = body[field] === '' || body[field] === undefined || body[field] === null
      ? 0
      : Number(body[field]);
    if (!Number.isFinite(value) || value < 0) {
      return { error: `${label} must be a non-negative number.` };
    }
    totals[field] = value;
  }
  if (totals.discountPercent > 100) {
    return { error: 'Discount percent cannot exceed 100.' };
  }
  if (!Array.isArray(body.lines) || body.lines.length === 0 || body.lines.length > 100) {
    return { error: 'Add between 1 and 100 item rows.' };
  }

  const lines = [];
  let gross = 0;
  for (const [index, line] of body.lines.entries()) {
    if (!line || typeof line !== 'object' || Array.isArray(line)) {
      return { error: `Item row ${index + 1} is invalid.` };
    }
    const itemCode = String(line.itemCode || '').trim();
    if (!itemCode || itemCode.length > 50) {
      return { error: `Item code is required on row ${index + 1}.` };
    }
    const price = Number(line.price);
    const qty = Number(line.qty);
    const free = line.free === '' || line.free === undefined || line.free === null ? 0 : Number(line.free);
    if (![price, qty, free].every(Number.isFinite) || price < 0 || qty <= 0 || free < 0) {
      return { error: `Row ${index + 1} needs a positive quantity and non-negative price/free quantity.` };
    }
    const expYear = line.expYear === '' || line.expYear === undefined || line.expYear === null
      ? null
      : Number(line.expYear);
    const expMonth = line.expMonth === '' || line.expMonth === undefined || line.expMonth === null
      ? null
      : Number(line.expMonth);
    if (expYear !== null && (!Number.isInteger(expYear) || expYear < 0 || expYear > 9999)) {
      return { error: `Expiry year on row ${index + 1} must be a valid year.` };
    }
    if (expMonth !== null && (!Number.isInteger(expMonth) || expMonth < 1 || expMonth > 12)) {
      return { error: `Expiry month on row ${index + 1} must be between 1 and 12.` };
    }
    const amount = Number((price * qty).toFixed(2));
    lines.push({
      itemCode,
      price,
      qty,
      free,
      expYear,
      expMonth,
      amount
    });
    gross += amount;
  }
  gross = Number(gross.toFixed(2));
  const totalGST = Number((totals.cgst + totals.sgst).toFixed(2));
  const netAmount = Number((
    gross - totals.discountAmount - totals.schemeAmount + totalGST
  ).toFixed(2));
  if (netAmount < 0) return { error: 'Discounts cannot make the net amount negative.' };

  return {
    values: {
      accountCode,
      invoiceNo,
      feedNo,
      billType,
      ...totals,
      totalGST,
      gross,
      netAmount,
      lines
    }
  };
}

async function loadTransaction(client, transactionType, id) {
  const headerResult = await client.query(`
    SELECT id, transactiontype AS type, invoiceno AS "invoiceNo",
      feedno AS "feedNo", accountcode AS "accountCode", name,
      doorno AS "doorNo", street, area, city, phone, cell, mailid AS "mailId",
      billtype AS "billType", discountpercent AS "discountPercent",
      discountamount AS "discountAmount", schemeamount AS "schemeAmount",
      cgst, sgst, totalgst AS "totalGST", gross, netamount AS "netAmount",
      createdat AS "createdAt"
    FROM stocktransactions
    WHERE id = $1 AND transactiontype = $2
  `, [id, transactionType]);
  if (!headerResult.rows.length) return null;

  const linesResult = await client.query(`
    SELECT id, itemcode AS "itemCode", itemname AS "itemName",
      price, qty, free, expyear AS "expYear", expmonth AS "expMonth", amount
    FROM stocktransactionlines
    WHERE transactionid = $1
    ORDER BY id
  `, [id]);
  const header = headerResult.rows[0];
  for (const field of [
    'discountPercent', 'discountAmount', 'schemeAmount', 'cgst', 'sgst',
    'totalGST', 'gross', 'netAmount'
  ]) {
    header[field] = Number(header[field]);
  }
  const lines = linesResult.rows.map((line) => ({
    ...line,
    price: Number(line.price),
    qty: Number(line.qty),
    free: Number(line.free),
    amount: Number(line.amount)
  }));
  return { ...header, lines };
}

async function validateTransactionAccount(client, type, accountCode) {
  const config = getTransactionType(type);
  const result = await client.query(`
    SELECT code, name, doorno AS "doorNo", street, area, city, phone,
      cell, mailid AS "mailId"
    FROM accounts
    WHERE code = $1 AND active = TRUE AND showin = ANY($2::integer[])
    LIMIT 1
  `, [accountCode, config.showin]);
  return result.rows[0] || null;
}

async function insertTransactionLines(client, transactionId, lines) {
  for (const line of lines) {
    const itemResult = await client.query(`
      SELECT code, name FROM items WHERE code = $1 AND active = TRUE LIMIT 1
    `, [line.itemCode]);
    if (!itemResult.rows.length) {
      throw Object.assign(new Error(`Active item ${line.itemCode} was not found.`), { status: 400 });
    }
    const item = itemResult.rows[0];
    await client.query(`
      INSERT INTO stocktransactionlines
        (transactionid, itemcode, itemname, price, qty, free, expyear, expmonth, amount)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
    `, [transactionId, item.code, item.name, line.price, line.qty, line.free,
      line.expYear, line.expMonth, line.amount]);
  }
}

async function saveTransaction(type, values, id) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const account = await validateTransactionAccount(client, type, values.accountCode);
    if (!account) {
      throw Object.assign(new Error('Select an active account configured for this transaction type.'), { status: 400 });
    }
    const accountFieldLimits = {
      code: 50,
      name: 255,
      doorNo: 100,
      street: 200,
      area: 100,
      city: 100,
      phone: 20,
      cell: 20,
      mailId: 150
    };
    for (const [field, limit] of Object.entries(accountFieldLimits)) {
      if (String(account[field] || '').length > limit) {
        throw Object.assign(
          new Error(`Account ${field} exceeds the ${limit}-character transaction limit.`),
          { status: 400 }
        );
      }
    }

    const transactionValues = [
      type, values.invoiceNo, values.feedNo, account.code, account.name,
      account.doorNo, account.street, account.area, account.city, account.phone,
      account.cell, account.mailId, values.billType, values.discountPercent,
      values.discountAmount, values.schemeAmount, values.cgst, values.sgst,
      values.totalGST, values.gross, values.netAmount
    ];
    let transactionId = id;
    if (id) {
      const updateResult = await client.query(`
        UPDATE stocktransactions
        SET invoiceno = $2, feedno = $3, accountcode = $4, name = $5,
          doorno = $6, street = $7, area = $8, city = $9, phone = $10,
          cell = $11, mailid = $12, billtype = $13, discountpercent = $14,
          discountamount = $15, schemeamount = $16, cgst = $17, sgst = $18,
          totalgst = $19, gross = $20, netamount = $21
        WHERE id = $22 AND transactiontype = $1
      `, [...transactionValues, id]);
      if (updateResult.rowCount === 0) {
        throw Object.assign(new Error('Transaction not found.'), { status: 404 });
      }
      await client.query('DELETE FROM stocktransactionlines WHERE transactionid = $1', [id]);
    } else {
      const insertResult = await client.query(`
        INSERT INTO stocktransactions
          (transactiontype, invoiceno, feedno, accountcode, name, doorno,
           street, area, city, phone, cell, mailid, billtype, discountpercent,
           discountamount, schemeamount, cgst, sgst, totalgst, gross, netamount)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13,
          $14, $15, $16, $17, $18, $19, $20, $21)
        RETURNING id
      `, transactionValues);
      transactionId = insertResult.rows[0].id;
    }

    await insertTransactionLines(client, transactionId, values.lines);
    const savedTransaction = await loadTransaction(client, type, transactionId);
    await client.query('COMMIT');
    return savedTransaction;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

app.get('/api/transactions/accounts', async (req, res) => {
  const type = String(req.query.type || '');
  const config = getTransactionType(type);
  if (!config) return res.status(400).json({ message: 'A valid transaction type is required.' });
  try {
    const search = String(req.query.search || '').trim();
    const result = await pool.query(`
      SELECT code, name, doorno, street, area, city, state, phone, cell, mailid
      FROM accounts
      WHERE active = TRUE AND showin = ANY($2::integer[])
        AND (code ILIKE $1 OR name ILIKE $1)
      ORDER BY CASE WHEN code = $3 THEN 0 ELSE 1 END, name, code
      LIMIT 1000
    `, [`%${search}%`, config.showin, search]);
    res.json({ accounts: result.rows });
  } catch (err) {
    console.error('Unable to find accounts for transaction:', err);
    res.status(500).json({ message: 'Unable to find accounts for transaction.' });
  }
});

app.get('/api/transactions/next-numbers', async (req, res) => {
  const type = String(req.query.type || '');
  if (!getTransactionType(type)) {
    return res.status(400).json({ message: 'A valid transaction type is required.' });
  }
  try {
    const numbers = await reserveTransactionNumbers(type);
    res.json(numbers);
  } catch (err) {
    console.error('Unable to generate transaction numbers:', err);
    res.status(500).json({ message: 'Unable to generate transaction numbers.' });
  }
});

app.get('/api/transactions', async (req, res) => {
  const type = String(req.query.type || '');
  if (!getTransactionType(type)) {
    return res.status(400).json({ message: 'A valid transaction type is required.' });
  }
  try {
    const search = `%${String(req.query.search || '').trim()}%`;
    const result = await pool.query(`
      SELECT id, invoiceno AS "invoiceNo", feedno AS "feedNo",
        accountcode AS "accountCode", name, billtype AS "billType",
        netamount AS "netAmount", createdat AS "createdAt"
      FROM stocktransactions
      WHERE transactiontype = $1
        AND (invoiceno ILIKE $2 OR feedno ILIKE $2
          OR accountcode ILIKE $2 OR name ILIKE $2)
      ORDER BY createdat DESC, id DESC
      LIMIT 250
    `, [type, search]);
    res.json({
      transactions: result.rows.map((transaction) => ({
        ...transaction,
        netAmount: Number(transaction.netAmount)
      }))
    });
  } catch (err) {
    console.error('Unable to find transactions:', err);
    res.status(500).json({ message: 'Unable to find transactions.' });
  }
});

app.get('/api/transactions/:type/:id', async (req, res) => {
  const type = String(req.params.type || '');
  const id = Number(req.params.id);
  if (!getTransactionType(type) || !Number.isInteger(id) || id < 1) {
    return res.status(400).json({ message: 'A valid transaction type and ID are required.' });
  }
  try {
    const transaction = await loadTransaction(pool, type, id);
    if (!transaction) return res.status(404).json({ message: 'Transaction not found.' });
    res.json({ transaction });
  } catch (err) {
    console.error('Unable to load transaction:', err);
    res.status(500).json({ message: 'Unable to load transaction.' });
  }
});

app.post('/api/transactions/:type', async (req, res) => {
  const type = String(req.params.type || '');
  if (!getTransactionType(type)) {
    return res.status(400).json({ message: 'A valid transaction type is required.' });
  }
  const parsed = parseTransactionValues(req.body);
  if (parsed.error) return res.status(400).json({ message: parsed.error });
  try {
    const transaction = await saveTransaction(type, parsed.values);
    res.status(201).json({ transaction });
  } catch (err) {
    console.error('Unable to save transaction:', err);
    if (isUniqueViolation(err)) {
      return res.status(409).json({ message: 'This invoice or feed number is already in use. Cancel and start a new transaction.' });
    }
    res.status(err.status || 500).json({
      message: err.status ? err.message : 'Unable to save transaction.'
    });
  }
});

app.put('/api/transactions/:type/:id', async (req, res) => {
  const type = String(req.params.type || '');
  const id = Number(req.params.id);
  if (!getTransactionType(type) || !Number.isInteger(id) || id < 1) {
    return res.status(400).json({ message: 'A valid transaction type and ID are required.' });
  }
  const parsed = parseTransactionValues(req.body);
  if (parsed.error) return res.status(400).json({ message: parsed.error });
  try {
    const transaction = await saveTransaction(type, parsed.values, id);
    res.json({ transaction });
  } catch (err) {
    console.error('Unable to update transaction:', err);
    res.status(err.status || 500).json({
      message: err.status ? err.message : 'Unable to update transaction.'
    });
  }
});

app.delete('/api/transactions/:type/:id', async (req, res) => {
  const type = String(req.params.type || '');
  const id = Number(req.params.id);
  if (!getTransactionType(type) || !Number.isInteger(id) || id < 1) {
    return res.status(400).json({ message: 'A valid transaction type and ID are required.' });
  }
  try {
    const result = await pool.query(
      'DELETE FROM stocktransactions WHERE id = $1 AND transactiontype = $2',
      [id, type]
    );
    if (result.rowCount === 0) {
      return res.status(404).json({ message: 'Transaction not found.' });
    }
    res.json({ success: true });
  } catch (err) {
    console.error('Unable to remove transaction:', err);
    res.status(500).json({ message: 'Unable to remove transaction.' });
  }
});

function decodeNewsXml(value) {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/gi, '$1')
    .replace(/<[^>]*>/g, '')
    .replace(/&#(x[0-9a-f]+|\d+);/gi, (entity, code) => {
      const codePoint = code[0].toLowerCase() === 'x'
        ? parseInt(code.slice(1), 16)
        : parseInt(code, 10);
      return Number.isFinite(codePoint) && codePoint >= 0 && codePoint <= 0x10ffff
        ? String.fromCodePoint(codePoint)
        : entity;
    })
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

function parseNewsFeed(xml, region) {
  return [...xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)]
    .slice(0, 8)
    .map(([, item]) => {
      const getTag = (tag) => {
        const match = item.match(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i'));
        return match ? decodeNewsXml(match[1].trim()) : '';
      };
      const title = getTag('title');
      const link = getTag('link');
      const publishedDate = new Date(getTag('pubDate'));
      return {
        region,
        title,
        link,
        publishedAt: Number.isNaN(publishedDate.getTime()) ? '' : publishedDate.toISOString()
      };
    })
    .filter((item) => item.title && item.link);
}

let newsCache = null;
app.get('/api/news', async (req, res) => {
  if (newsCache && newsCache.expiresAt > Date.now()) {
    return res.json({ news: newsCache.news, updatedAt: newsCache.updatedAt });
  }

  const feeds = [
    { region: 'India', query: 'India when:1d' },
    { region: 'Hyderabad', query: 'Hyderabad when:1d' }
  ];
  try {
    const news = (await Promise.all(feeds.map(async ({ region, query }) => {
      const feedUrl = new URL('https://news.google.com/rss/search');
      feedUrl.searchParams.set('q', query);
      feedUrl.searchParams.set('hl', 'en-IN');
      feedUrl.searchParams.set('gl', 'IN');
      feedUrl.searchParams.set('ceid', 'IN:en');

      const response = await fetch(feedUrl, { signal: AbortSignal.timeout(10000) });
      if (!response.ok) {
        throw new Error(`News feed request failed (HTTP ${response.status}).`);
      }
      return parseNewsFeed(await response.text(), region);
    }))).flat();
    if (news.length === 0) throw new Error('The news feeds returned no headlines.');

    newsCache = {
      news,
      updatedAt: new Date().toISOString(),
      expiresAt: Date.now() + 10 * 60 * 1000
    };
    res.json({ news, updatedAt: newsCache.updatedAt });
  } catch (err) {
    console.error("Unable to load today's news:", err);
    res.status(502).json({ message: "Today's news is temporarily unavailable." });
  }
});

const PORT = process.env.PORT || 5000;
initializeDatabase()
  .then(() => app.listen(PORT, () => console.log(`🚀 Server listening on ${PORT}`)))
  .catch((err) => {
    console.error('Unable to connect to Neon or initialize the database:', err);
    process.exitCode = 1;
  });
