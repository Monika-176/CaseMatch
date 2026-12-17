import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Simulate } from 'react-dom/test-utils';
import { MemoryRouter } from 'react-router-dom';
import DailySummariesPage from './DailySummariesPage';
import api from '../utils/api';

jest.mock('../utils/api', () => ({
  get: jest.fn(),
  post: jest.fn(),
  patch: jest.fn(),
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

const sampleSummary = {
  summary_id: 'sum-1',
  case_number: 'CM-2026-0102',
  case_title: 'R. Sundaram v. K. Balasubramanian',
  hearing_date: '2026-11-29',
  case_stage: 'Arguments',
  proceedings: 'Both parties appeared before the court and submitted arguments.',
  arguments: 'Petitioner counsel argued valid 15-day quit notice.',
  court_directions: 'Additional supporting documents were requested.',
  case_status: 'Pending further hearing',
  next_hearing: '2026-12-15',
  generation_method: 'EXTRACTIVE_GROUNDED',
  status: 'DRAFT',
  source_records: [{ source_id: 'PROC-20261129-01:NOTES', source_type: 'Hearing Notes', title: 'Court Hearing Notes' }],
};

test('generates draft daily summary, verifies it, builds consolidated report, and searches summaries', async () => {
  let summariesState = [];
  let reportState = null;

  api.get.mockImplementation((url) => {
    if (url.startsWith('/daily-summaries/workspace')) {
      return Promise.resolve({
        data: {
          data: {
            date: '2026-11-29',
            available_dates: ['2026-11-29'],
            proceedings: [
              {
                proceeding_id: 'PROC-20261129-01',
                case_number: 'CM-2026-0102',
                case_title: 'R. Sundaram v. K. Balasubramanian',
                hearing_date: '2026-11-29',
                case_stage: 'Arguments',
                case_status: 'Pending further hearing',
                next_hearing: '2026-12-15',
                hearing_notes: 'Both parties appeared before the court.',
                court_order: 'Additional supporting documents were requested.',
              },
            ],
            summaries: summariesState,
            report: reportState,
            total_verified_count: summariesState.filter((s) => s.status === 'VERIFIED').length,
          },
        },
      });
    }
    if (url.startsWith('/daily-summaries/search')) {
      return Promise.resolve({ data: { data: [{ ...sampleSummary, status: 'VERIFIED' }] } });
    }
    return Promise.resolve({ data: { data: [] } });
  });

  api.post.mockImplementation((url) => {
    if (url === '/daily-summaries/generate') {
      summariesState = [sampleSummary];
      return Promise.resolve({ data: { data: sampleSummary } });
    }
    if (url === '/daily-summaries/sum-1/verify') {
      summariesState = [{ ...sampleSummary, status: 'VERIFIED' }];
      return Promise.resolve({ data: { data: summariesState[0] } });
    }
    if (url === '/daily-summaries/report') {
      reportState = {
        report_id: 'rep-1',
        report_date: '2026-11-29',
        total_cases: 1,
        verified_count: 1,
        draft_count: 0,
        status: 'VERIFIED',
        report_text: 'CONSOLIDATED DAILY COURT PROCEEDINGS REPORT — 2026-11-29\n1. Case CM-2026-0102',
      };
      return Promise.resolve({ data: { data: reportState } });
    }
    return Promise.resolve({ data: { data: {} } });
  });

  await mount(<DailySummariesPage />);
  expect(container.textContent).toContain('CM-2026-0102');

  await act(async () => btn('Generate Draft Summary').click());
  expect(container.textContent).toContain('Draft — Verification Required');
  expect(container.textContent).toContain('Additional supporting documents were requested.');

  await act(async () => btn('Verify & Archive').click());
  expect(container.textContent).toContain('1 Verified Archived');

  await act(async () => btn('Generate Daily Report').click());
  await act(async () => btn('Consolidated Daily Report').click());
  expect(container.textContent).toContain('CONSOLIDATED DAILY COURT PROCEEDINGS REPORT');

  await act(async () => btn('Search Summaries').click());
  const qInput = container.querySelector('#sum-search-q');
  await act(async () => Simulate.change(qInput, { target: { value: 'CM-2026-0102' } }));
  await act(async () => btn('Run Search').click());
  expect(container.textContent).toContain('CM-2026-0102');
});
