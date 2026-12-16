import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Panel, Spinner } from '../components/UI';
import api from '../utils/api';

const CASE_TYPES = ['Criminal','Civil','Family','Property','Labour','Traffic','Other'];
const PRIORITIES  = ['Normal','Senior Citizen','Differently-Abled','Emergency'];

export default function FileCasePage() {
  const navigate = useNavigate();
  const [form, setForm] = useState({ title:'', description:'', case_type:'Criminal', priority:'Normal', district:'' });
  const [aiPreview, setAiPreview] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(null);
  const [error, setError] = useState('');

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const fetchAiPreview = async () => {
    if (!form.case_type) return;
    setPreviewLoading(true);
    try {
      const r = await api.post('/ai/assign-preview', { case_type: form.case_type, district: form.district });
      setAiPreview(r.data.data);
    } catch(e) {}
    finally { setPreviewLoading(false); }
  };

  const handleSubmit = async () => {
    if (!form.title || !form.description) { setError('Title and description are required.'); return; }
    setError(''); setSubmitting(true);
    try {
      const r = await api.post('/cases', form);
      setSuccess(r.data.data);
    } catch(e) {
      setError(e.response?.data?.message || 'Failed to submit case');
    } finally { setSubmitting(false); }
  };

  if (success) return (
    <div className="panel" style={{ maxWidth: 560, margin: '0 auto' }}>
      <div className="panel-body" style={{ textAlign: 'center', padding: 40 }}>
        <div style={{ fontSize: 48, marginBottom: 16 }}>✅</div>
        <h2 style={{ fontFamily:'var(--font-display)', color:'var(--gold2)', marginBottom:10 }}>Case Submitted!</h2>
        <p style={{ color:'var(--text2)', marginBottom:20 }}>
          Your case "<strong style={{color:'var(--text)'}}>{success.title}</strong>" has been filed.<br/>
          Waiting for lawyer assignment.
        </p>
        <div style={{ background:'var(--bg3)', borderRadius:'var(--radius)', padding:'12px 16px', marginBottom:20, fontSize:13, color:'var(--text2)' }}>
          <div>Case Type: <strong style={{color:'var(--text)'}}>{success.case_type}</strong></div>
          <div>Priority: <strong style={{color:'var(--amber)'}}>{success.priority}</strong></div>
          <div>Status: <strong style={{color:'var(--blue)'}}>Submitted</strong></div>
        </div>
        <button className="btn btn-gold btn-full" onClick={() => navigate('/my-cases')}>View My Cases →</button>
      </div>
    </div>
  );

  return (
    <div className="grid-2" style={{ alignItems:'start' }}>
      <Panel title="📝 Submit New Case">
        {error && <div className="auth-error" style={{ marginBottom:14 }}>⚠ {error}</div>}
        <div className="gap-y">
          <div className="form-group">
            <label className="form-label">Case Title *</label>
            <input className="form-input" placeholder="Brief title of the case"
              value={form.title} onChange={e => set('title', e.target.value)} />
          </div>
          <div className="form-group">
            <label className="form-label">Case Category *</label>
            <select className="form-select" value={form.case_type} onChange={e => { set('case_type', e.target.value); setAiPreview(null); }}>
              {CASE_TYPES.map(t => <option key={t}>{t}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">Priority</label>
            <select className="form-select" value={form.priority} onChange={e => set('priority', e.target.value)}>
              {PRIORITIES.map(p => <option key={p}>{p}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">District</label>
            <input className="form-input" placeholder="e.g. Chennai" value={form.district} onChange={e => { set('district', e.target.value); setAiPreview(null); }} />
          </div>
          <div className="form-group">
            <label className="form-label">Case Description *</label>
            <textarea className="form-textarea" placeholder="Describe the case in detail — what happened, when, where, who was involved…"
              value={form.description} onChange={e => set('description', e.target.value)} />
          </div>
          <div style={{ display:'flex', gap:8 }}>
            <button className="btn btn-outline" style={{ flex:1 }} onClick={fetchAiPreview} disabled={previewLoading}>
              {previewLoading ? '…' : '🤖 Preview AI Assignment'}
            </button>
            <button className="btn btn-gold" style={{ flex:1 }} onClick={handleSubmit} disabled={submitting}>
              {submitting ? 'Submitting…' : '📤 Submit Case'}
            </button>
          </div>
        </div>
      </Panel>

      <div className="gap-y">
        {/* AI Preview */}
        <Panel title="🤖 AI Court Assignment Preview">
          {previewLoading && <Spinner />}
          {!previewLoading && !aiPreview && (
            <div className="text-muted">Click "Preview AI Assignment" to see which judge and court would be assigned.</div>
          )}
          {aiPreview && (
            <div className="gap-y">
              {aiPreview.recommended && (
                <div className="ai-panel" style={{ marginBottom:0 }}>
                  <div className="ai-header"><div className="ai-dot"/><div className="ai-title">Top Recommendation</div></div>
                  <div style={{ fontSize:13, color:'var(--text2)', lineHeight:2 }}>
                    <div>👨‍⚖️ Judge: <strong style={{color:'var(--gold2)'}}>{aiPreview.recommended.judge.name}</strong></div>
                    <div>🏛 Court: <strong style={{color:'var(--text)'}}>{aiPreview.recommended.judge.court}</strong></div>
                    <div>📍 District: {aiPreview.recommended.judge.district}</div>
                    <div>⭐ Efficiency: <strong style={{color:'var(--teal)'}}>{aiPreview.recommended.judge.efficiency_score}</strong></div>
                    <div>⏳ Pending Cases: {aiPreview.recommended.judge.cases_pending}</div>
                    <div>🎯 AI Score: <strong style={{color:'var(--blue)'}}>{aiPreview.recommended.score}</strong></div>
                  </div>
                </div>
              )}
              {aiPreview.ranked_judges?.slice(1).map((item, i) => (
                <div key={i} style={{ background:'var(--bg3)', border:'1px solid var(--border)', borderRadius:'var(--radius)', padding:'10px 14px', fontSize:12 }}>
                  <div style={{ color:'var(--text)', fontWeight:500 }}>#{i+2} {item.judge.name}</div>
                  <div style={{ color:'var(--text3)' }}>{item.judge.court} · Score: {item.score}</div>
                </div>
              ))}
            </div>
          )}
        </Panel>

        {/* Workflow */}
        <Panel title="📋 Case Workflow">
          <div style={{ fontSize:13, color:'var(--text2)', lineHeight:2.2 }}>
            {[
              ['1️⃣','Citizen submits case description'],
              ['2️⃣','Choose a lawyer from directory'],
              ['3️⃣','Lawyer reviews & accepts'],
              ['4️⃣','AI engine auto-assigns court & judge'],
              ['5️⃣','Court Manager approves → Case number generated'],
              ['6️⃣','Hearings auto-scheduled'],
              ['7️⃣','AI assists judge with similar cases'],
              ['8️⃣','Judgment delivered → Crime record updated'],
            ].map(([n, t]) => <div key={n}>{n} {t}</div>)}
          </div>
        </Panel>
      </div>
    </div>
  );
}
