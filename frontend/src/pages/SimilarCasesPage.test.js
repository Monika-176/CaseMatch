import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Simulate } from 'react-dom/test-utils';
import { MemoryRouter } from 'react-router-dom';
import SimilarCasesPage from './SimilarCasesPage';
import api from '../utils/api';

jest.mock('../utils/api', () => ({
  get: jest.fn(),
  post: jest.fn(),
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

test('Use Data populates case description, retrieves similar precedents, and opens judgment modal', async () => {
  api.get.mockImplementation((url) => {
    if (url === '/precedents/metadata') {
      return Promise.resolve({
        data: { data: { categories: ['Civil / Tenancy'], locations: ['Chennai'], statuses: ['Final / No Appeal Filed'], total_judgments: 12 } },
      });
    }
    if (url === '/precedents/CM-2022-0145/judgment') {
      return Promise.resolve({
        data: {
          data: {
            case_number: 'CM-2022-0145',
            case_title: 'R. Sundaram v. K. Balasubramanian',
            court_name: 'XII Small Causes Court, Chennai',
            court_location: 'Chennai, Chennai District, Tamil Nadu',
            judgment_date: '2022-09-14T00:00:00.000Z',
            legal_status: 'Final / No Appeal Filed',
            judgment_copy_text: 'IN THE COURT OF THE XII JUDGE, COURT OF SMALL CAUSES, CHENNAI',
            file_name: 'Judgment_CM_2022_0145.txt',
          },
        },
      });
    }
    return Promise.resolve({ data: { data: {} } });
  });

  api.post.mockResolvedValue({
    data: {
      data: {
        engine: 'HYBRID_BM25_LSA',
        summary: 'Retrieved 1 relevant precedent(s).',
        judicial_notice: 'CaseMatch retrieves previously decided judgments for legal reference; it does not predict or generate the judgment for the current case.',
        results: [
          {
            case_number: 'CM-2022-0145',
            case_title: 'R. Sundaram v. K. Balasubramanian',
            case_description: 'Tenant continued occupation after lease expiry despite statutory notice.',
            court_name: 'XII Small Causes Court, Chennai',
            court_location: 'Chennai, Chennai District, Tamil Nadu',
            judgment_date: '2022-09-14T00:00:00.000Z',
            legal_provisions: 'Transfer of Property Act Section 106',
            judgment: 'Eviction permitted after verification of the agreement and notice.',
            judicial_reasoning: 'Valid 15-day quit notice duly served.',
            similarity_score: 94,
            bm25_component: 1,
            semantic_component: 0.92,
            legal_status: 'Final / No Appeal Filed',
            matched_terms: ['tenant', 'vacate', 'notice'],
            file_name: 'Judgment_CM_2022_0145.txt',
          },
        ],
      },
    },
  });

  await mount(<SimilarCasesPage />);
  await act(async () => btn('Use Data').click());

  expect(api.post).toHaveBeenCalledWith(
    '/precedents/search',
    expect.objectContaining({
      description: expect.stringContaining('tenant refuses to vacate'),
    })
  );
  expect(container.textContent).toContain('CM-2022-0145');
  expect(container.textContent).toContain('94% match');
  expect(container.textContent).toContain('Eviction permitted');

  await act(async () => btn('View Judgment Copy').click());
  expect(HTMLDialogElement.prototype.showModal).toHaveBeenCalled();
  expect(container.textContent).toContain('COURT OF SMALL CAUSES, CHENNAI');
});
