import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Simulate } from 'react-dom/test-utils';
import { MemoryRouter } from 'react-router-dom';
import { JudgeHearingsPage } from './JudgePages';
import api from '../utils/api';

jest.mock('../utils/api', () => ({
  get: jest.fn(),
  post: jest.fn(),
  patch: jest.fn(),
  put: jest.fn(),
  delete: jest.fn(),
}));

let container, root;
beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  jest.clearAllMocks();
  HTMLDialogElement.prototype.showModal = jest.fn();
  HTMLDialogElement.prototype.close = jest.fn();
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

const mount = async (node) =>
  act(async () => {
    root.render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        {node}
      </MemoryRouter>
    );
  });

const btn = (txt) => [...container.querySelectorAll('button')].find((b) => b.textContent.includes(txt));

const baseWorkspace = {
  preferences: {
    working_hours: { start: '10:30', end: '16:30' },
    working_days: [0, 1, 2, 3, 4],
    preferred_days: [0, 1, 2, 3, 4],
    preferred_sessions: ['MORNING', 'AFTERNOON'],
    max_hearings_per_day: 4,
    max_hearings_per_session: 2,
    court_holidays: [],
    unavailable_dates: [],
    unavailable_sessions: [],
  },
  leaves: [],
  leave_dates: [],
  drafts: [
    {
      proposal_id: 'prop-1',
      mode: 'AUTO_SCHEDULE',
      status: 'DRAFT',
      solver_status: 'OPTIMAL',
      formula: '5D + 3P + 2W + 4R',
      costs: { D: 0, P: 0, W: 1, R: 0, total: 2 },
      flagged: [],
      items: [
        {
          item_id: 'item-1',
          case_id: 'c1',
          case_number: 'DEMO/CHN/2026/001',
          title: 'A. Raman v. S. Iyer',
          stage: 'First Hearing',
          urgency: 'Normal',
          scheduled_date: '2026-12-07',
          session: 'MORNING',
          start_time: '10:30 AM',
          action: 'PROPOSED',
          edited_by_judge: false,
        },
      ],
    },
  ],
  confirmed_history: [],
};

const sampleHearing = {
  _id: 'h1',
  case_id: { _id: 'c1', case_number: 'DEMO/CHN/2026/001', title: 'A. Raman v. S. Iyer' },
  scheduled_date: '2026-12-10T00:00:00.000Z',
  session: 'MORNING',
  start_time: '10:30 AM',
  court: 'SIM-CIVIL_TRIAL',
  status: 'Scheduled',
  source: 'AUTO_CP_SAT',
  history: [],
};

const sampleCase = {
  _id: 'c1',
  case_number: 'DEMO/CHN/2026/001',
  title: 'A. Raman v. S. Iyer',
  priority: 'Normal',
  workflow_status: 'ALLOCATED',
  status: 'ALLOCATED',
};

test('judge can switch tabs, edit a proposed CP-SAT schedule, validate, and confirm', async () => {
  api.get.mockImplementation((url) => {
    if (url === '/hearings') return Promise.resolve({ data: { data: [sampleHearing] } });
    if (url === '/cases') return Promise.resolve({ data: { data: [sampleCase] } });
    if (url === '/schedule/workspace') return Promise.resolve({ data: { data: baseWorkspace } });
    return Promise.resolve({ data: { data: [] } });
  });
  api.patch.mockResolvedValue({
    data: {
      data: {
        proposal: {
          ...baseWorkspace.drafts[0],
          items: [{ ...baseWorkspace.drafts[0].items[0], scheduled_date: '2026-12-11', session: 'AFTERNOON', edited_by_judge: true }],
        },
        validation: { valid: true, items: [{ item_id: 'item-1', valid: true, conflicts: [], warnings: [] }] },
      },
    },
  });
  api.post.mockResolvedValue({ data: { data: { proposal: {}, hearings: [] } } });

  await mount(<JudgeHearingsPage />);
  expect(container.textContent).toContain('My Calendar');
  expect(container.textContent).toContain('DEMO/CHN/2026/001');

  await act(async () => btn('Auto-Scheduler').click());
  expect(container.textContent).toContain('5D + 3P + 2W + 4R');

  const dateInput = container.querySelector('input[aria-label="Scheduled date for DEMO/CHN/2026/001"]');
  const sessSelect = container.querySelector('select[aria-label="Session for DEMO/CHN/2026/001"]');
  await act(async () => {
    Simulate.change(dateInput, { target: { value: '2026-12-11' } });
    Simulate.change(sessSelect, { target: { value: 'AFTERNOON' } });
  });

  await act(async () => btn('Confirm & Notify Parties').click());
  expect(api.patch).toHaveBeenCalledWith(
    '/schedule/proposals/prop-1',
    expect.objectContaining({
      items: expect.arrayContaining([
        expect.objectContaining({ item_id: 'item-1', scheduled_date: '2026-12-11', session: 'AFTERNOON', edited_by_judge: true }),
      ]),
    })
  );
  expect(api.post).toHaveBeenCalledWith(
    '/schedule/proposals/prop-1/confirm',
    expect.objectContaining({ reason: expect.any(String) })
  );
});

test('judge can record leave directly without approval and open edit modal for confirmed hearing', async () => {
  api.get.mockImplementation((url) => {
    if (url === '/hearings') return Promise.resolve({ data: { data: [sampleHearing] } });
    if (url === '/cases') return Promise.resolve({ data: { data: [sampleCase] } });
    if (url === '/schedule/workspace') return Promise.resolve({ data: { data: { ...baseWorkspace, drafts: [] } } });
    return Promise.resolve({ data: { data: [] } });
  });
  api.post.mockResolvedValue({ data: { data: { leave: { _id: 'l1' }, affected_count: 1, proposal: null } } });

  await mount(<JudgeHearingsPage />);
  await act(async () => btn('Edit Schedule').click());
  expect(HTMLDialogElement.prototype.showModal).toHaveBeenCalled();
  await act(async () => btn('Cancel').click());

  await act(async () => btn('Leave & Rescheduling').click());
  const reasonInput = container.querySelector('#leave-reason');
  await act(async () => Simulate.change(reasonInput, { target: { value: 'Personal leave' } }));
  await act(async () => Simulate.submit(container.querySelector('form')));

  expect(api.post).toHaveBeenCalledWith(
    '/schedule/leave',
    expect.objectContaining({ reason: 'Personal leave', auto_reschedule: true })
  );
});

test('judge can configure policy weights, verify case priority, and run policy-based CP-SAT scheduling', async () => {
  api.get.mockImplementation((url) => {
    if (url === '/hearings') return Promise.resolve({ data: { data: [sampleHearing] } });
    if (url === '/cases') return Promise.resolve({ data: { data: [sampleCase] } });
    if (url === '/schedule/workspace') return Promise.resolve({ data: { data: { ...baseWorkspace, drafts: [] } } });
    if (url === '/priority/policy') {
      return Promise.resolve({
        data: {
          data: {
            policy: {
              weights: { w1_urgency: 0.35, w2_age: 0.25, w3_vulnerable: 0.25, w4_court_policy: 0.15 },
              aging: { enabled: true, threshold_days: 90, boost_per_30_days: 10, max_age_score: 100 },
              enabled_categories: { senior_citizen: true, person_with_disability: true, urgent_case: true, custody_matter: true, long_pending: true, special_case: true },
              category_points: { senior_citizen: 75, person_with_disability: 85, urgent_case: 90, custody_matter: 95, long_pending: 70, special_case: 85 },
            },
            cases: [sampleCase],
            evaluation: {
              formula: 'P = w1*U + w2*A + w3*V + w4*C',
              ranked_cases: [
                {
                  case_id: 'c1',
                  case_number: 'DEMO/CHN/2026/001',
                  title: 'A. Raman v. S. Iyer',
                  case_age_days: 120,
                  aging_applied: true,
                  categories: ['Senior Citizen', 'Long-Pending Case'],
                  components: { U: 0, A: 70, V: 75, C: 50 },
                  priority_score: 43.75,
                  tier: 'ELEVATED_PRIORITY',
                  cpsat_delay_weight: 3,
                  accessibility_accommodations: 'Morning slot',
                },
              ],
              experimental_fixed_quota_order: ['DEMO/CHN/2026/001'],
              policy_disclosure: 'Configurable priority weights are experimental scheduling parameters.',
            },
          },
        },
      });
    }
    return Promise.resolve({ data: { data: [] } });
  });
  api.put.mockResolvedValue({
    data: {
      data: {
        policy: {
          weights: { w1_urgency: 0.4, w2_age: 0.2, w3_vulnerable: 0.25, w4_court_policy: 0.15 },
          aging: { enabled: true, threshold_days: 90, boost_per_30_days: 10, max_age_score: 100 },
          enabled_categories: { senior_citizen: true, person_with_disability: true, urgent_case: true, custody_matter: true, long_pending: true, special_case: true },
          category_points: { senior_citizen: 75, person_with_disability: 85, urgent_case: 90, custody_matter: 95, long_pending: 70, special_case: 85 },
        },
        evaluation: {
          ranked_cases: [
            {
              case_id: 'c1',
              case_number: 'DEMO/CHN/2026/001',
              title: 'A. Raman v. S. Iyer',
              case_age_days: 120,
              aging_applied: true,
              categories: ['Senior Citizen', 'Long-Pending Case'],
              components: { U: 0, A: 70, V: 75, C: 50 },
              priority_score: 43.75,
              tier: 'ELEVATED_PRIORITY',
              cpsat_delay_weight: 3,
              accessibility_accommodations: 'Morning slot',
            },
          ],
        },
      },
    },
  });
  api.post.mockResolvedValue({ data: { data: { proposal: baseWorkspace.drafts[0], evaluation: {} } } });

  await mount(<JudgeHearingsPage />);
  await act(async () => btn('Priority Policy').click());
  expect(container.textContent).toContain('P = w1U + w2A + w3V + w4C');
  expect(container.textContent).toContain('Senior Citizen');
  expect(container.textContent).toContain('43.75');

  await act(async () => btn('Save Policy & Recalculate').click());
  expect(api.put).toHaveBeenCalledWith('/priority/policy', expect.objectContaining({ weights: expect.any(Object) }));

  await act(async () => btn('Run Policy-Based CP-SAT Scheduling').click());
  expect(api.post).toHaveBeenCalledWith('/priority/schedule', {});
});
