import React, { useEffect, useState } from 'react';
import api from '../utils/api';
import { Panel, Spinner } from '../components/UI';

const collections = {
  public_judge_postings: ['Judicial postings', { post_id: 'Posting ID', public_name: 'Name as published', designation_normalized: 'Designation', court_group: 'Court group', location: 'Location', source_page_updated: 'Source updated' }],
  public_court_groups: ['Court groups', { court_group: 'Court group', location: 'Location', listed_post_count: 'Listed postings' }],
  police_station_jurisdiction_2024: ['Police station jurisdictions (2024)', { station_code: 'Station code', station_name: 'Station', court_number: 'Court number', unit: 'Unit', document_case_class: 'Case class' }],
  legal_rule_register: ['Legal references', { rule_id: 'Reference ID', topic: 'Topic', legal_reference: 'Citation' }],
};

export default function DataSourcesPage() {
  const [kind, setKind] = useState('public_judge_postings');
  const [records, setRecords] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    api.get('/reference-records/' + kind, { signal: controller.signal })
      .then(r => setRecords(r.data.data))
      .catch(() => { if (!controller.signal.aborted) setError('Unable to load reference records. Please refresh to retry.'); });
    return () => controller.abort();
  }, [kind]);
  const [title, fields] = collections[kind];
  return <div className="gap-y">
    <Panel title="About CaseMatch"><p>CaseMatch is undergoing prototype development, testing and evaluation. Pilot testing is planned for a later stage.</p>
      <p>Information compiled from publicly available sources is stored in the CaseMatch database. Published postings and references may differ from current official records. The allocation workflow uses a separate evaluation roster.</p></Panel>
    <Panel title="Public-source records"><label className="f1-field">Collection
      <select value={kind} onChange={e => { setRecords(null); setError(''); setKind(e.target.value); }}>
        {Object.entries(collections).map(([key, [name]]) => <option key={key} value={key}>{name}</option>)}
      </select></label>
      {error ? <p role="alert">{error}</p> : records === null ? <Spinner /> : !records.length ? <p>No records available.</p> :
        <div className="f1-table"><table className="data-table" aria-label={title}>
          <thead><tr>{Object.values(fields).map(label => <th key={label} scope="col">{label}</th>)}<th scope="col">Source</th></tr></thead>
          <tbody>{records.map(({key, row}) => <tr key={key}>{Object.keys(fields).map(field => <td key={field}>{row[field] ?? '—'}</td>)}
            <td>{/^https?:\/\//i.test(row.source_url || '') ? <a href={row.source_url} target="_blank" rel="noreferrer">View source</a> : '—'}</td></tr>)}</tbody>
        </table></div>}
    </Panel>
  </div>;
}
