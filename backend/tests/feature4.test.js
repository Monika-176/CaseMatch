const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const path = require('path');
const { spawn } = require('child_process');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const request = require('supertest');
const { MongoMemoryReplSet } = require('mongodb-memory-server');

process.env.JWT_SECRET = crypto.randomBytes(32).toString('hex');
process.env.ML_SERVICE_SECRET = crypto.randomBytes(32).toString('hex');
process.env.ML_SERVICE_URL = 'http://127.0.0.1:18094';
process.env.API_RATE_LIMIT = '10000';
process.env.NODE_ENV = 'test';

const app = require('../app');
const User = require('../models/User');

let repl, python, judgeToken, citizenToken;

const apiCall = (token, method, url, body) => {
  let req = request(app)[method]('/api' + url);
  if (token) req = req.set('Authorization', 'Bearer ' + token);
  return body === undefined ? req : req.send(body);
};

before(async () => {
  repl = await MongoMemoryReplSet.create({
    replSet: { count: 1 },
    binary: { version: '7.0.14', downloadDir: path.resolve(__dirname, '../node_modules/.cache/mongodb-memory-server') },
  });
  await mongoose.connect(repl.getUri('feature4_test'));

  const citizen = await User.create({
    name: 'Citizen Account',
    email: 'f4-citizen@example.invalid',
    password: crypto.randomBytes(16).toString('hex'),
    role: 'citizen',
  });
  const judge = await User.create({
    name: 'Judicial Officer',
    email: 'f4-judge@example.invalid',
    password: crypto.randomBytes(16).toString('hex'),
    role: 'judge',
    judge_id: 'F4-J001',
    court: 'SIM-CIVIL_TRIAL',
    district: 'CHENNAI',
  });
  citizenToken = jwt.sign({ id: citizen._id }, process.env.JWT_SECRET);
  judgeToken = jwt.sign({ id: judge._id }, process.env.JWT_SECRET);

  const dir = path.resolve(__dirname, '../../casematch_feature1');
  const exe = process.platform === 'win32' ? path.join(dir, '.venv/Scripts/python.exe') : path.join(dir, '.venv/bin/python');
  python = spawn(exe, ['-m', 'uvicorn', 'app:app', '--host', '127.0.0.1', '--port', '18094'], {
    cwd: dir,
    env: process.env,
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let errors = '';
  python.stderr.on('data', d => { errors += d; });
  for (let i = 0; i < 100; i++) {
    try {
      const r = await fetch(process.env.ML_SERVICE_URL + '/health');
      if (r.ok) return;
    } catch (_) {}
    await new Promise(r => setTimeout(r, 100));
  }
  throw new Error('Python service failed: ' + errors);
}, { timeout: 240000 });

after(async () => {
  if (python) python.kill();
  await mongoose.disconnect();
  if (repl) await repl.stop();
});

test('Feature 4 enforces judge RBAC, retrieves ranked similar cases via hybrid search, filters metadata, and downloads judgments', async () => {
  // Non-judge blocked
  assert.equal((await apiCall(citizenToken, 'post', '/precedents/search', { description: 'Tenant refuses to vacate' })).status, 403);

  // Empty description rejected
  assert.equal((await apiCall(judgeToken, 'post', '/precedents/search', { description: '' })).status, 400);

  // Metadata list
  const metaRes = await apiCall(judgeToken, 'get', '/precedents/metadata');
  assert.equal(metaRes.status, 200);
  assert.equal(metaRes.body.data.total_judgments, 12);

  // Hybrid search on tenancy eviction description
  const searchRes = await apiCall(judgeToken, 'post', '/precedents/search', {
    description: 'A tenant refuses to vacate a rented property after the rental agreement expires, despite receiving a legal notice from the property owner.',
  });
  assert.equal(searchRes.status, 200, JSON.stringify(searchRes.body));
  const data = searchRes.body.data;
  assert.equal(data.engine, 'HYBRID_BM25_LSA');
  assert.ok(data.results.length >= 3);
  const topIds = data.results.slice(0, 3).map(r => r.case_number);
  assert.ok(topIds.includes('CM-2022-0145'));
  assert.ok(topIds.includes('CM-2023-0281'));
  assert.ok(topIds.includes('CM-2024-0312'));

  // Verify all required fields on retrieved case
  for (const field of ['case_number', 'case_description', 'court_name', 'court_location', 'judgment_date', 'legal_provisions', 'judgment', 'judicial_reasoning', 'similarity_score', 'legal_status']) {
    assert.ok(data.results[0][field] !== undefined && data.results[0][field] !== null, `Missing ${field}`);
  }

  // Metadata filter by court_location
  const filteredRes = await apiCall(judgeToken, 'post', '/precedents/search', {
    description: 'tenant vacate rental agreement legal notice',
    court_location: 'Coimbatore',
  });
  assert.equal(filteredRes.status, 200);
  assert.equal(filteredRes.body.data.results.length, 1);
  assert.equal(filteredRes.body.data.results[0].case_number, 'CM-2024-0312');

  // View & Download original judgment copy
  const viewRes = await apiCall(judgeToken, 'get', '/precedents/CM-2022-0145/judgment');
  assert.equal(viewRes.status, 200);
  assert.ok(viewRes.body.data.judgment_copy_text.includes('SMALL CAUSES'));

  const dlRes = await apiCall(judgeToken, 'get', '/precedents/CM-2022-0145/download');
  assert.equal(dlRes.status, 200);
  assert.ok(dlRes.headers['content-disposition'].includes('Judgment_CM_2022_0145.txt'));
});
