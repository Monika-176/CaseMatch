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
process.env.ML_SERVICE_URL = 'http://127.0.0.1:18096';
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
  await mongoose.connect(repl.getUri('feature6_test'));

  const citizen = await User.create({
    name: 'Citizen Account',
    email: 'f6-citizen@example.invalid',
    password: crypto.randomBytes(16).toString('hex'),
    role: 'citizen',
  });
  const judge = await User.create({
    name: 'Judicial Officer',
    email: 'f6-judge@example.invalid',
    password: crypto.randomBytes(16).toString('hex'),
    role: 'judge',
    judge_id: 'F6-J001',
    court: 'XII Small Causes Court, Chennai',
    district: 'CHENNAI',
  });
  citizenToken = jwt.sign({ id: citizen._id }, process.env.JWT_SECRET);
  judgeToken = jwt.sign({ id: judge._id }, process.env.JWT_SECRET);

  const dir = path.resolve(__dirname, '../../casematch_feature1');
  const exe = process.platform === 'win32' ? path.join(dir, '.venv/Scripts/python.exe') : path.join(dir, '.venv/bin/python');
  python = spawn(exe, ['-m', 'uvicorn', 'app:app', '--host', '127.0.0.1', '--port', '18096'], {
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

test('Feature 6 enforces judge RBAC, summarizes proceedings + text attachments, verifies, consolidates daily report, and searches verified archive', async () => {
  // Non-judge blocked
  assert.equal((await apiCall(citizenToken, 'get', '/daily-summaries/workspace?date=2026-11-29')).status, 403);

  // Workspace lists seeded proceedings for 2026-11-29
  const ws = await apiCall(judgeToken, 'get', '/daily-summaries/workspace?date=2026-11-29');
  assert.equal(ws.status, 200, JSON.stringify(ws.body));
  assert.equal(ws.body.data.proceedings.length, 3);
  assert.equal(ws.body.data.proceedings[0].case_number, 'CM-2026-0102');

  // Generate grounded draft summary from proceeding + attached text transcript
  const genRes = await apiCall(judgeToken, 'post', '/daily-summaries/generate', {
    proceeding_id: 'PROC-20261129-01',
    hearing_date: '2026-11-29',
    disable_llm: true,
    attachments: [{
      filename: 'court_order_notes.txt',
      mimetype: 'text/plain',
      content_base64: Buffer.from('Court directed production of postal receipts before 2026-12-15.', 'utf8').toString('base64'),
    }],
  });
  assert.equal(genRes.status, 201, JSON.stringify(genRes.body));
  const summary = genRes.body.data;
  assert.equal(summary.status, 'DRAFT');
  assert.equal(summary.case_number, 'CM-2026-0102');
  assert.ok(summary.source_records.length >= 3);
  assert.equal(summary.extracted_attachments[0].method, 'PLAIN_TEXT');

  // Edit summary before verification
  const editRes = await apiCall(judgeToken, 'patch', `/daily-summaries/${summary.summary_id}`, {
    court_directions: 'Additional supporting documents and postal tracking receipts requested.',
  });
  assert.equal(editRes.status, 200);
  assert.equal(editRes.body.data.edited_by_judge, true);

  // Before verification, search for VERIFIED returns 0
  const preSearch = await apiCall(judgeToken, 'get', '/daily-summaries/search?q=CM-2026-0102&status=VERIFIED');
  assert.equal(preSearch.status, 200);
  assert.equal(preSearch.body.data.length, 0);

  // Verify summary
  const verRes = await apiCall(judgeToken, 'post', `/daily-summaries/${summary.summary_id}/verify`, {
    verification_note: 'Verified against court order and notes',
  });
  assert.equal(verRes.status, 200);
  assert.equal(verRes.body.data.status, 'VERIFIED');

  // Search verified summaries
  const postSearch = await apiCall(judgeToken, 'get', '/daily-summaries/search?q=postal%20tracking&status=VERIFIED');
  assert.equal(postSearch.status, 200);
  assert.equal(postSearch.body.data.length, 1);

  // Generate & download Consolidated Daily Court Report
  const repRes = await apiCall(judgeToken, 'post', '/daily-summaries/report', { report_date: '2026-11-29' });
  assert.equal(repRes.status, 201, JSON.stringify(repRes.body));
  const report = repRes.body.data;
  assert.equal(report.verified_count, 1);
  assert.ok(report.report_text.includes('CM-2026-0102'));

  const dlRes = await apiCall(judgeToken, 'get', `/daily-summaries/report/${report.report_id}/download`);
  assert.equal(dlRes.status, 200);
  assert.ok(dlRes.headers['content-disposition'].includes('Daily_Court_Report_2026-11-29.txt'));
});
