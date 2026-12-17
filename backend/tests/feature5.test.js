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
process.env.ML_SERVICE_URL = 'http://127.0.0.1:18095';
process.env.API_RATE_LIMIT = '10000';
process.env.NODE_ENV = 'test';

const app = require('../app');
const User = require('../models/User');
const Case = require('../models/Case');

let repl, python, judge, citizen, judgeToken, citizenToken, ordinaryCase, priorityCase;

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
  await mongoose.connect(repl.getUri('feature5_test'));

  citizen = await User.create({
    name: 'Citizen Account',
    email: 'f5-citizen@example.invalid',
    password: crypto.randomBytes(16).toString('hex'),
    role: 'citizen',
  });
  judge = await User.create({
    name: 'Judicial Officer',
    email: 'f5-judge@example.invalid',
    password: crypto.randomBytes(16).toString('hex'),
    role: 'judge',
    judge_id: 'F5-J001',
    court: 'SIM-CIVIL_TRIAL',
    district: 'CHENNAI',
  });
  citizenToken = jwt.sign({ id: citizen._id }, process.env.JWT_SECRET);
  judgeToken = jwt.sign({ id: judge._id }, process.env.JWT_SECRET);

  ordinaryCase = await Case.create({
    case_id: 'F5-C1',
    case_number: 'DEMO/CHN/2026/F5-001',
    title: 'Ordinary Civil Claim',
    description: 'Standard monetary claim',
    case_type: 'Civil',
    priority: 'Normal',
    status: 'ALLOCATED',
    citizen_id: citizen._id,
    judge_id: judge._id,
    filed_date: new Date('2026-12-01T00:00:00.000Z'),
  });

  priorityCase = await Case.create({
    case_id: 'F5-C2',
    case_number: 'DEMO/CHN/2026/F5-002',
    title: 'Senior Citizen Custody & Urgent Matter',
    description: 'Priority matter involving senior citizen and accessibility accommodation',
    case_type: 'Civil',
    priority: 'Normal',
    status: 'ALLOCATED',
    citizen_id: citizen._id,
    judge_id: judge._id,
    filed_date: new Date('2026-08-01T00:00:00.000Z'),
  });

  const dir = path.resolve(__dirname, '../../casematch_feature1');
  const exe = process.platform === 'win32' ? path.join(dir, '.venv/Scripts/python.exe') : path.join(dir, '.venv/bin/python');
  python = spawn(exe, ['-m', 'uvicorn', 'app:app', '--host', '127.0.0.1', '--port', '18095'], {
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

test('Feature 5 enforces judge RBAC, configurable policy weights, case verification, aging, and CP-SAT priority scheduling', async () => {
  // Non-judge blocked
  assert.equal((await apiCall(citizenToken, 'get', '/priority/policy')).status, 403);

  // Verify priority profile on priorityCase
  const verifyRes = await apiCall(judgeToken, 'patch', `/priority/cases/${priorityCase._id}`, {
    senior_citizen_verified: true,
    age_years: 72,
    disability_verified: true,
    accessibility_accommodations: 'Ground floor courtroom + morning session',
    statutory_urgency: true,
    custody_matter: true,
    special_direction_ref: 'DIR-2026-08',
    verified_by_court: true,
  });
  assert.equal(verifyRes.status, 200, JSON.stringify(verifyRes.body));
  assert.equal(verifyRes.body.data.priority_profile.senior_citizen_verified, true);

  // Update policy weights & aging
  const updPol = await apiCall(judgeToken, 'put', '/priority/policy', {
    weights: { w1_urgency: 0.4, w2_age: 0.2, w3_vulnerable: 0.25, w4_court_policy: 0.15 },
    aging: { enabled: true, threshold_days: 90, boost_per_30_days: 15, max_age_score: 100 },
  });
  assert.equal(updPol.status, 200);
  const ranked = updPol.body.data.evaluation.ranked_cases;
  assert.equal(ranked[0].case_number, 'DEMO/CHN/2026/F5-002');
  assert.ok(ranked[0].priority_score > ranked[1].priority_score);
  assert.ok(ranked[0].categories.includes('Senior Citizen'));
  assert.ok(ranked[0].categories.includes('Person with Disability'));
  assert.ok(ranked[0].categories.includes('Long-Pending Case'));

  // Restrict court daily capacity to 1 so priority case strictly gets earlier date in CP-SAT
  await apiCall(judgeToken, 'put', '/schedule/preferences', {
    max_hearings_per_day: 1,
    max_hearings_per_session: 1,
  });

  const schedRes = await apiCall(judgeToken, 'post', '/priority/schedule', {
    horizon_start: '2026-12-07',
    horizon_days: 14,
  });
  assert.equal(schedRes.status, 201, JSON.stringify(schedRes.body));
  const items = schedRes.body.data.proposal.items;
  assert.equal(items.length, 2);
  const byNo = Object.fromEntries(items.map(i => [i.case_number, i]));
  assert.ok(byNo['DEMO/CHN/2026/F5-002'].scheduled_date < byNo['DEMO/CHN/2026/F5-001'].scheduled_date);
});
