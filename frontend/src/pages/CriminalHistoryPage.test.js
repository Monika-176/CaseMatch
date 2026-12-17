import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Simulate } from 'react-dom/test-utils';
import { MemoryRouter } from 'react-router-dom';
import CriminalHistoryPage from './CriminalHistoryPage';
import api from '../utils/api';

jest.mock('../utils/api', () => ({
  get: jest.fn(),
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

test('retrieves chronological convictions by Aadhaar and switches to document retrieval with modal view', async () => {
  api.get.mockImplementation((url) => {
    if (url === '/criminal-history/reference-ids') {
      return Promise.resolve({
        data: { data: [{ aadhaar: '432156789012', person_name: 'Suresh Kumar', conviction_count: 1, other_case_count: 1, document_count: 2 }] },
      });
    }
    if (url === '/criminal-history/audit') {
      return Promise.resolve({ data: { data: [] } });
    }
    if (url.startsWith('/criminal-history/convictions')) {
      return Promise.resolve({
        data: {
          data: {
            found: true,
            aadhaar: '432156789012',
            aadhaar_masked: 'XXXX-XXXX-9012',
            person_name: 'Suresh Kumar',
            non_conviction_count: 1,
            judicial_notice: 'Previous convictions must not automatically establish guilt in a new case.',
            convictions: [
              {
                record_id: 'CONV-4321-01',
                case_number: 'CC/412/2021',
                case_details: 'Residential burglary at Anna Nagar West',
                offence: 'IPC Sections 457, 380',
                court_name: 'IX Metropolitan Magistrate Court, Saidapet',
                court_location: 'Chennai, Chennai District, Tamil Nadu',
                judgment_date: '2021-04-20T00:00:00.000Z',
                judgment_details: 'Convicted on eyewitness and recovery mahazar evidence.',
                punishment: '1 year simple imprisonment',
                appeal_status: 'Final / No Appeal Filed',
                judgment_doc_id: 'DOC-4321-JDG-2021',
              },
            ],
          },
        },
      });
    }
    if (url.startsWith('/criminal-history/documents?')) {
      return Promise.resolve({
        data: {
          data: {
            aadhaar: '432156789012',
            aadhaar_masked: 'XXXX-XXXX-9012',
            person_name: 'Suresh Kumar',
            search_mode: 'NLP_TFIDF',
            documents: [
              {
                document_id: 'DOC-4321-FIR-2021',
                case_number: 'CC/412/2021',
                case_title: 'State v. Suresh Kumar',
                document_date: '2021-02-10T00:00:00.000Z',
                document_type: 'FIR Copy',
                legal_status: 'Convicted',
                issuing_authority: 'K-4 Anna Nagar PS',
                summary: 'FIR under Sections 457 and 380 IPC',
                file_name: 'FIR_CC_412_2021.txt',
              },
            ],
            non_conviction_cases: [
              {
                case_number: 'CR/89/2025',
                legal_status: 'Pending Trial',
                offence: 'BNS Section 281',
                court_name: 'IV Metropolitan Magistrate Court, Saidapet',
                court_location: 'Chennai, Chennai District, Tamil Nadu',
                case_date: '2025-02-11T00:00:00.000Z',
                summary: 'Pending trial; not a conviction.',
              },
            ],
          },
        },
      });
    }
    if (url === '/criminal-history/documents/DOC-4321-FIR-2021') {
      return Promise.resolve({
        data: {
          data: {
            document_id: 'DOC-4321-FIR-2021',
            case_number: 'CC/412/2021',
            case_title: 'State v. Suresh Kumar',
            document_date: '2021-02-10T00:00:00.000Z',
            document_type: 'FIR Copy',
            legal_status: 'Convicted',
            issuing_authority: 'K-4 Anna Nagar PS',
            content_text: 'FIRST INFORMATION REPORT — K-4 Anna Nagar Police Station',
            file_name: 'FIR_CC_412_2021.txt',
          },
        },
      });
    }
    return Promise.resolve({ data: { data: [] } });
  });

  await mount(<CriminalHistoryPage />);
  await act(async () => btn('432156789012').click());
  expect(container.textContent).toContain('CC/412/2021');
  expect(container.textContent).toContain('IX Metropolitan Magistrate Court, Saidapet');
  expect(container.textContent).toContain('1 year simple imprisonment');

  await act(async () => btn('3.2 Criminal Case Document Retrieval').click());
  const qInput = container.querySelector('#doc-nlp-query');
  await act(async () => Simulate.change(qInput, { target: { value: 'gold burglary' } }));
  await act(async () => btn('Retrieve Case Documents').click());
  expect(container.textContent).toContain('FIR Copy');
  expect(container.textContent).toContain('CR/89/2025');

  await act(async () => btn('View').click());
  expect(HTMLDialogElement.prototype.showModal).toHaveBeenCalled();
  expect(container.textContent).toContain('FIRST INFORMATION REPORT');
});
