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
process.env.ML_SERVICE_URL = 'http://127.0.0.1:18093';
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
  await mongoose.connect(repl.getUri('feature3_test'));

  const citizen = await User.create({
    name: 'Citizen Account',
    email: 'f3-citizen@example.invalid',
    password: crypto.randomBytes(16).toString('hex'),
    role: 'citizen',
  });
  const judge = await User.create({
    name: 'Judicial Officer',
    email: 'f3-judge@example.invalid',
    password: crypto.randomBytes(16).toString('hex'),
    role: 'judge',
    judge_id: 'F3-J001',
    court: 'SIM-CIVIL_TRIAL',
    district: 'CHENNAI',
  });
  citizenToken = jwt.sign({ id: citizen._id }, process.env.JWT_SECRET);
  judgeToken = jwt.sign({ id: judge._id }, process.env.JWT_SECRET);

  const dir = path.resolve(__dirname, '../../casematch_feature1');
  const exe = process.platform === 'win32' ? path.join(dir, '.venv/Scripts/python.exe') : path.join(dir, '.venv/bin/python');
  python = spawn(exe, ['-m', 'uvicorn', 'app:app', '--host', '127.0.0.1', '--port', '18093'], {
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

test('Feature 3 enforces judge RBAC, Aadhaar-only chronological convictions, NLP/metadata document retrieval, and downloads', async () => {
  // Non-judge blocked
  assert.equal((await apiCall(citizenToken, 'get', '/criminal-history/convictions?aadhaar=432156789012')).status, 403);

  // Invalid Aadhaar rejected
  assert.equal((await apiCall(judgeToken, 'get', '/criminal-history/convictions?aadhaar=12345')).status, 400);

  // 3.1 Chronological conviction retrieval by Aadhaar card number
  const convRes = await apiCall(judgeToken, 'get', '/criminal-history/convictions?aadhaar=4321-5678-9012');
  assert.equal(convRes.status, 200, JSON.stringify(convRes.body));
  const convData = convRes.body.data;
  assert.equal(convData.found, true);
  assert.equal(convData.person_name, 'Suresh Kumar');
  assert.equal(convData.convictions.length, 3);
  assert.equal(convData.non_conviction_count, 2);

  // Chronological order check (2021 -> 2022 -> 2023)
  const dates = convData.convictions.map(c => new Date(c.judgment_date).getTime());
  assert.ok(dates[0] < dates[1] && dates[1] < dates[2]);

  // All 10 required fields present
  for (const field of ['case_number', 'case_details', 'offence', 'court_name', 'court_location', 'judgment_date', 'judgment_details', 'punishment', 'appeal_status', 'judgment_doc_id']) {
    assert.ok(convData.convictions[0][field], `Missing ${field}`);
  }

  // Update conviction appeal status
  const updRes = await apiCall(judgeToken, 'patch', '/criminal-history/convictions/432156789012/CONV-4321-03', {
    appeal_status: 'Sentence Modified',
    updated_note: 'Sentence modified by Sessions Court in Crl.A. 312/2023',
  });
  assert.equal(updRes.status, 200);
  assert.equal(updRes.body.data.appeal_status, 'Sentence Modified');

  // 3.2 Criminal case document retrieval (all documents + separate non-conviction cases)
  const docsRes = await apiCall(judgeToken, 'get', '/criminal-history/documents?aadhaar=432156789012');
  assert.equal(docsRes.status, 200);
  assert.ok(docsRes.body.data.documents.length >= 10);
  assert.equal(docsRes.body.data.non_conviction_cases.length, 2);

  // NLP query ranks gold burglary FIR/charge sheet/evidence
  const nlpRes = await apiCall(judgeToken, 'get', '/criminal-history/documents?aadhaar=432156789012&q=gold%20bangles%20burglary&docType=FIR%20Copy');
  assert.equal(nlpRes.status, 200);
  assert.equal(nlpRes.body.data.search_mode, 'NLP_TFIDF');
  assert.equal(nlpRes.body.data.documents[0].document_id, 'DOC-4321-FIR-2021');

  // View & Download document
  const viewRes = await apiCall(judgeToken, 'get', '/criminal-history/documents/DOC-4321-CS-2021');
  assert.equal(viewRes.status, 200);
  assert.ok(viewRes.body.data.content_text.includes('CHARGE SHEET'));

  const dlRes = await apiCall(judgeToken, 'get', '/criminal-history/documents/DOC-4321-FIR-2021/download');
  assert.equal(dlRes.status, 200);
  assert.ok(dlRes.headers['content-disposition'].includes('FIR_CC_412_2021.txt'));
  assert.ok(dlRes.text.includes('FIRST INFORMATION REPORT'));

  // Audit logs recorded
  const auditRes = await apiCall(judgeToken, 'get', '/criminal-history/audit');
  assert.equal(auditRes.status, 200);
  assert.ok(auditRes.body.data.length >= 4);
});
