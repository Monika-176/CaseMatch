import React, { useCallback, useEffect, useState } from 'react';
import { Panel, Badge, Modal, Spinner } from '../components/UI';
import api from '../utils/api';
import './Feature2.css';

const CATEGORY_LABELS = [
  ['senior_citizen', 'Senior Citizens'],
  ['person_with_disability', 'Persons with Disabilities'],
  ['urgent_case', 'Urgent Cases'],
  ['custody_matter', 'Custody-Related Matters'],
  ['long_pending', 'Long-Pending Cases'],
  ['special_case', 'Special Cases (Court Direction)'],
];

function tierBadge(tier) {
  if (tier === 'HIGH_PRIORITY') return 'red';
  if (tier === 'ELEVATED_PRIORITY') return 'amber';
  return 'blue';
}

export function PriorityPolicyTab({ onScheduleGenerated }) {
  const [policy, setPolicy] = useState(null);
  const [cases, setCases] = useState([]);
  const [evaluation, setEvaluation] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [editingCase, setEditingCase] = useState(null);
  const [caseForm, setCaseForm] = useState({});

  const load = useCallback(async () => {
    setError('');
    try {
      const r = await api.get('/priority/policy');
      setPolicy(r.data.data.policy);
      setCases(r.data.data.cases || []);
      setEvaluation(r.data.data.evaluation);
    } catch (e) {
      setError(e.response?.data?.message || 'Unable to load priority policy');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const setWeight = (key, val) => {
    setPolicy((p) => ({ ...p, weights: { ...p.weights, [key]: Number(val) } }));
  };

  const setAging = (key, val) => {
    setPolicy((p) => ({ ...p, aging: { ...p.aging, [key]: val } }));
  };

  const toggleCat = (key) => {
    setPolicy((p) => ({
      ...p,
      enabled_categories: { ...p.enabled_categories, [key]: !p.enabled_categories[key] },
    }));
  };

  const setCatPoints = (key, val) => {
    setPolicy((p) => ({
      ...p,
      category_points: { ...p.category_points, [key]: Number(val) },
    }));
  };

  const savePolicy = async () => {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const r = await api.put('/priority/policy', {
        weights: policy.weights,
        aging: {
          ...policy.aging,
          threshold_days: Number(policy.aging.threshold_days),
          boost_per_30_days: Number(policy.aging.boost_per_30_days),
          max_age_score: Number(policy.aging.max_age_score),
        },
        enabled_categories: policy.enabled_categories,
        category_points: policy.category_points,
      });
      setPolicy(r.data.data.policy);
      setEvaluation(r.data.data.evaluation);
      setMessage('Configurable priority policy saved and case scores recalculated.');
    } catch (e) {
      setError(e.response?.data?.message || 'Unable to save priority policy');
    } finally {
      setBusy(false);
    }
  };

  const openVerifyModal = (row) => {
    const raw = cases.find((c) => String(c._id) === String(row.case_id)) || {};
    const prof = raw.priority_profile || {};
    setEditingCase(row);
    setCaseForm({
      senior_citizen_verified: Boolean(prof.senior_citizen_verified || raw.priority === 'Senior Citizen'),
      age_years: prof.age_years ?? '',
      disability_verified: Boolean(prof.disability_verified || raw.priority === 'Differently-Abled'),
      accessibility_accommodations: prof.accessibility_accommodations || '',
      statutory_urgency: Boolean(prof.statutory_urgency || raw.priority === 'Emergency'),
      custody_matter: Boolean(prof.custody_matter),
      special_direction_ref: prof.special_direction_ref || '',
      verified_by_court: Boolean(prof.verified_by_court),
      notes: prof.notes || '',
    });
  };

  const saveCaseVerification = async (e) => {
    e.preventDefault();
    if (!editingCase) return;
    setBusy(true);
    setError('');
    try {
      await api.patch(`/priority/cases/${editingCase.case_id}`, {
        ...caseForm,
        age_years: caseForm.age_years === '' ? undefined : Number(caseForm.age_years),
      });
      setEditingCase(null);
      await load();
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to update case priority');
    } finally {
      setBusy(false);
    }
  };

  const generatePrioritySchedule = async () => {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await api.post('/priority/schedule', {});
      setMessage('Policy-based CP-SAT schedule generated. Opening Auto-Scheduler draft for review & editing.');
      if (onScheduleGenerated) await onScheduleGenerated();
    } catch (e) {
      setError(e.response?.data?.message || 'Unable to generate policy-based schedule');
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <Spinner />;
  if (!policy) return <div role="alert" className="f2-alert is-error">{error || 'Priority policy unavailable.'}</div>;

  const ranked = evaluation?.ranked_cases || [];

  return (
    <div className="gap-y">
      {editingCase && (
        <Modal title={`Verify Priority — ${editingCase.case_number || editingCase.title}`} onClose={() => setEditingCase(null)}>
          <form onSubmit={saveCaseVerification} className="gap-y">
            <div className="f2-check-row">
              <label className="f2-check-label">
                <input
                  type="checkbox"
                  checked={!!caseForm.senior_citizen_verified}
                  onChange={(e) => setCaseForm((f) => ({ ...f, senior_citizen_verified: e.target.checked }))}
                />
                Senior Citizen (Verified)
              </label>
              <label className="f2-check-label">
                <input
                  type="checkbox"
                  checked={!!caseForm.disability_verified}
                  onChange={(e) => setCaseForm((f) => ({ ...f, disability_verified: e.target.checked }))}
                />
                Person with Disability (Verified)
              </label>
              <label className="f2-check-label">
                <input
                  type="checkbox"
                  checked={!!caseForm.statutory_urgency}
                  onChange={(e) => setCaseForm((f) => ({ ...f, statutory_urgency: e.target.checked }))}
                />
                Statutory / Judicial Urgency
              </label>
              <label className="f2-check-label">
                <input
                  type="checkbox"
                  checked={!!caseForm.custody_matter}
                  onChange={(e) => setCaseForm((f) => ({ ...f, custody_matter: e.target.checked }))}
                />
                Custody-Related Matter
              </label>
              <label className="f2-check-label">
                <input
                  type="checkbox"
                  checked={!!caseForm.verified_by_court}
                  onChange={(e) => setCaseForm((f) => ({ ...f, verified_by_court: e.target.checked }))}
                />
                Court Policy Verification Confirmed
              </label>
            </div>
            <div className="f2-grid-2">
              <div className="form-group">
                <label htmlFor="prio-age-years" className="form-label">Applicant Age (optional)</label>
                <input
                  id="prio-age-years"
                  className="form-input"
                  type="number"
                  min={0}
                  max={120}
                  value={caseForm.age_years}
                  onChange={(e) => setCaseForm((f) => ({ ...f, age_years: e.target.value }))}
                />
              </div>
              <div className="form-group">
                <label htmlFor="prio-dir-ref" className="form-label">Special Court Direction Ref (optional)</label>
                <input
                  id="prio-dir-ref"
                  className="form-input"
                  placeholder="e.g. DIR-2026-14"
                  value={caseForm.special_direction_ref}
                  onChange={(e) => setCaseForm((f) => ({ ...f, special_direction_ref: e.target.value }))}
                />
              </div>
            </div>
            <div className="form-group">
              <label htmlFor="prio-access" className="form-label">Accessibility Accommodations (optional)</label>
              <input
                id="prio-access"
                className="form-input"
                placeholder="e.g. Ground floor courtroom / morning slot / interpreter"
                value={caseForm.accessibility_accommodations}
                onChange={(e) => setCaseForm((f) => ({ ...f, accessibility_accommodations: e.target.value }))}
              />
            </div>
            <div className="flex-row">
              <button type="submit" className="btn btn-gold" disabled={busy}>Save Priority Verification</button>
              <button type="button" className="btn btn-outline" onClick={() => setEditingCase(null)}>Cancel</button>
            </div>
          </form>
        </Modal>
      )}

      <Panel
        title="Configurable Policy-Based Priority Engine"
        actions={<Badge type="gold">P = w1U + w2A + w3V + w4C</Badge>}
      >
        <p className="text-muted" style={{ marginBottom: 12 }}>
          {evaluation?.policy_disclosure || 'Configurable priority weights are experimental scheduling parameters, not official judicial policies. Mandatory deadlines and judicial directions are enforced as hard constraints before ranking.'}
        </p>

        {error && <div role="alert" className="f2-alert is-error">{error}</div>}
        {message && <div className="f2-alert is-ok">{message}</div>}

        <div className="f2-grid-2" style={{ marginBottom: 14 }}>
          <div style={{ border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: 12 }}>
            <h3 style={{ fontSize: 14, marginBottom: 8 }}>Formula Weights (normalized automatically)</h3>
            <div className="f2-grid-2">
              <div className="form-group">
                <label htmlFor="w1-u" className="form-label">w1 · Urgency (U)</label>
                <input id="w1-u" className="form-input" type="number" step="0.05" min="0" max="1" value={policy.weights.w1_urgency} onChange={(e) => setWeight('w1_urgency', e.target.value)} />
              </div>
              <div className="form-group">
                <label htmlFor="w2-a" className="form-label">w2 · Case Age (A)</label>
                <input id="w2-a" className="form-input" type="number" step="0.05" min="0" max="1" value={policy.weights.w2_age} onChange={(e) => setWeight('w2_age', e.target.value)} />
              </div>
              <div className="form-group">
                <label htmlFor="w3-v" className="form-label">w3 · Vulnerable Person (V)</label>
                <input id="w3-v" className="form-input" type="number" step="0.05" min="0" max="1" value={policy.weights.w3_vulnerable} onChange={(e) => setWeight('w3_vulnerable', e.target.value)} />
              </div>
              <div className="form-group">
                <label htmlFor="w4-c" className="form-label">w4 · Court Policy (C)</label>
                <input id="w4-c" className="form-input" type="number" step="0.05" min="0" max="1" value={policy.weights.w4_court_policy} onChange={(e) => setWeight('w4_court_policy', e.target.value)} />
              </div>
            </div>
          </div>

          <div style={{ border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: 12 }}>
            <h3 style={{ fontSize: 14, marginBottom: 8 }}>Aging Mechanism (Prevents Starvation)</h3>
            <label className="f2-check-label" style={{ marginBottom: 10 }}>
              <input type="checkbox" checked={!!policy.aging.enabled} onChange={(e) => setAging('enabled', e.target.checked)} />
              Enable gradual priority boost for long-waiting ordinary cases
            </label>
            <div className="f2-grid-3">
              <div className="form-group">
                <label htmlFor="age-thresh" className="form-label">Threshold (days)</label>
                <input id="age-thresh" className="form-input" type="number" min="1" value={policy.aging.threshold_days} onChange={(e) => setAging('threshold_days', e.target.value)} />
              </div>
              <div className="form-group">
                <label htmlFor="age-boost" className="form-label">Boost / 30d</label>
                <input id="age-boost" className="form-input" type="number" min="0" max="50" value={policy.aging.boost_per_30_days} onChange={(e) => setAging('boost_per_30_days', e.target.value)} />
              </div>
              <div className="form-group">
                <label htmlFor="age-max" className="form-label">Max Age Score</label>
                <input id="age-max" className="form-input" type="number" min="10" max="100" value={policy.aging.max_age_score} onChange={(e) => setAging('max_age_score', e.target.value)} />
              </div>
            </div>
          </div>
        </div>

        <div style={{ border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: 12, marginBottom: 12 }}>
          <h3 style={{ fontSize: 14, marginBottom: 8 }}>Priority Categories &amp; Policy Points (0–100)</h3>
          <div className="f2-grid-3">
            {CATEGORY_LABELS.map(([key, label]) => (
              <div key={key} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <label className="f2-check-label">
                  <input type="checkbox" checked={!!policy.enabled_categories[key]} onChange={() => toggleCat(key)} />
                  {label}
                </label>
                <input
                  aria-label={`${label} points`}
                  className="form-input"
                  style={{ width: 74 }}
                  type="number"
                  min={0}
                  max={100}
                  value={policy.category_points[key]}
                  onChange={(e) => setCatPoints(key, e.target.value)}
                />
              </div>
            ))}
          </div>
        </div>

        <div className="flex-row">
          <button type="button" className="btn btn-outline" onClick={savePolicy} disabled={busy}>
            Save Policy &amp; Recalculate
          </button>
          <button type="button" className="btn btn-gold" onClick={generatePrioritySchedule} disabled={busy || ranked.length === 0}>
            Run Policy-Based CP-SAT Scheduling
          </button>
        </div>
      </Panel>

      <Panel title={`Priority Classification & Ranking (${ranked.length} active cases)`}>
        {ranked.length === 0 ? (
          <p className="text-muted">No active assigned cases on your docket.</p>
        ) : (
          <div className="f2-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Rank / Case</th>
                  <th>Age</th>
                  <th>Verified Categories</th>
                  <th>U / A / V / C</th>
                  <th>Score (P)</th>
                  <th>CP-SAT Weight</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {ranked.map((r, idx) => (
                  <tr key={r.case_id}>
                    <td>
                      <strong>#{idx + 1} · {r.case_number || r.title}</strong>
                      <div style={{ fontSize: 12, color: 'var(--text2)' }}>{r.title}</div>
                      {r.accessibility_accommodations && (
                        <div style={{ fontSize: 11, color: 'var(--teal)' }}>
                          Accommodation: {r.accessibility_accommodations}
                        </div>
                      )}
                    </td>
                    <td style={{ fontSize: 12 }}>
                      {r.case_age_days} days
                      {r.aging_applied && <div><Badge type="amber">Aged</Badge></div>}
                    </td>
                    <td>
                      {r.categories.length === 0 ? (
                        <Badge type="blue">Standard</Badge>
                      ) : (
                        <div className="flex-row" style={{ flexWrap: 'wrap', gap: 4 }}>
                          {r.categories.map((cat) => <Badge key={cat} type="gold">{cat}</Badge>)}
                        </div>
                      )}
                    </td>
                    <td style={{ fontSize: 12 }}>
                      {r.components.U} / {r.components.A} / {r.components.V} / {r.components.C}
                    </td>
                    <td>
                      <Badge type={tierBadge(r.tier)}>{r.priority_score} ({r.tier})</Badge>
                    </td>
                    <td style={{ fontSize: 12 }}>
                      {r.cpsat_delay_weight}x
                    </td>
                    <td>
                      <button type="button" className="btn btn-outline btn-sm" onClick={() => openVerifyModal(r)}>
                        Verify / Edit Priority
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {evaluation?.experimental_fixed_quota_order?.length > 0 && (
          <details style={{ marginTop: 14 }}>
            <summary style={{ cursor: 'pointer', color: 'var(--gold2)', fontSize: 13 }}>
              Experimental Baseline Comparison (Policy Ranking vs Fixed 1-per-10 Quota)
            </summary>
            <div style={{ fontSize: 12, color: 'var(--text2)', marginTop: 8 }}>
              <div><strong>Policy-Driven Order:</strong> {ranked.map((r) => r.case_number || r.title).join(' → ')}</div>
              <div style={{ marginTop: 4 }}><strong>Experimental Fixed-Quota Baseline:</strong> {evaluation.experimental_fixed_quota_order.join(' → ')}</div>
            </div>
          </details>
        )}
      </Panel>
    </div>
  );
}
