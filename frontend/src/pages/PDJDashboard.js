import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Spinner } from '../components/UI';
import api from '../utils/api';

export default function PDJDashboard() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [cases, setCases] = useState([]);
  const [judges, setJudges] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCase, setSelectedCase] = useState(null);
  const [showReassign, setShowReassign] = useState(false);
  const [reassignData, setReassignData] = useState({ caseId: '', judgeId: '', reason: '' });

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      setLoading(true);
      const [casesRes, judgesRes] = await Promise.all([
        api.get('/cases'),
        api.get('/judges')
      ]);
      setCases(casesRes.data.data || []);
      setJudges(judgesRes.data.data || []);
    } catch (err) {
      console.error('Failed to fetch data:', err);
    } finally {
      setLoading(false);
    }
  };

  const filteredCases = cases.filter(c =>
    c.case_number?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    c.title?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const handleReassign = async () => {
    try {
      await api.patch(`/cases/${reassignData.caseId}/reassign`, {
        new_judge_id: reassignData.judgeId,
        reason: reassignData.reason
      });
      setShowReassign(false);
      setReassignData({ caseId: '', judgeId: '', reason: '' });
      fetchData(); // Refresh data
    } catch (err) {
      alert('Failed to reassign case: ' + (err.response?.data?.message || err.message));
    }
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'Ongoing': return 'var(--amber)';
      case 'Scheduled': return 'var(--blue)';
      case 'Court Accepted': return 'var(--teal)';
      case 'Judgment Delivered': return 'var(--green)';
      default: return 'var(--text3)';
    }
  };

  if (loading) return <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh' }}><Spinner /></div>;

  return (
    <div style={{ padding: '28px' }}>
      <div style={{ marginBottom: '24px' }}>
        <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 28, color: 'var(--text)', margin: '0 0 8px' }}>
          👑 Principal District Judge Dashboard
        </h1>
        <p style={{ color: 'var(--text3)', fontSize: 14 }}>Chennai District Court Management</p>
      </div>

      {/* Stats Cards */}
      <div className="stat-grid" style={{ marginBottom: '28px' }}>
        <div className="stat-card gold">
          <div className="stat-icon">📋</div>
          <div className="stat-value">{cases.length}</div>
          <div className="stat-label">Total Cases</div>
          <div className="stat-sub">All district cases</div>
        </div>
        <div className="stat-card blue">
          <div className="stat-icon">👨‍⚖️</div>
          <div className="stat-value">{judges.length}</div>
          <div className="stat-label">District Judges</div>
          <div className="stat-sub">Active judges</div>
        </div>
        <div className="stat-card teal">
          <div className="stat-icon">⚖️</div>
          <div className="stat-value">{cases.filter(c => c.status === 'Ongoing').length}</div>
          <div className="stat-label">Ongoing Cases</div>
          <div className="stat-sub">Active proceedings</div>
        </div>
        <div className="stat-card green">
          <div className="stat-icon">✅</div>
          <div className="stat-value">{cases.filter(c => c.status === 'Judgment Delivered').length}</div>
          <div className="stat-label">Completed Cases</div>
          <div className="stat-sub">This year</div>
        </div>
      </div>

      {/* Case Management Panel */}
      <div className="panel" style={{ marginBottom: '28px' }}>
        <div className="panel-header">
          <div className="panel-title">📁 Case Management</div>
          <div style={{ display: 'flex', gap: '8px' }}>
            <input
              className="form-input"
              placeholder="Search by case number or title..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              style={{ width: '250px', fontSize: '13px' }}
            />
          </div>
        </div>
        <div className="panel-body">
          {filteredCases.length === 0 ? (
            <div style={{ textAlign: 'center', color: 'var(--text3)', padding: '40px' }}>
              No cases found
            </div>
          ) : (
            <div style={{ display: 'grid', gap: '12px' }}>
              {filteredCases.map((caseItem) => (
                <div
                  key={caseItem._id}
                  style={{
                    padding: '16px',
                    border: '1px solid var(--border)',
                    borderRadius: '8px',
                    background: 'var(--bg3)',
                    cursor: 'pointer',
                    transition: 'all 0.15s'
                  }}
                  onMouseOver={(e) => e.target.style.borderColor = 'var(--gold)'}
                  onMouseOut={(e) => e.target.style.borderColor = 'var(--border)'}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px' }}>
                    <div style={{ flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '4px' }}>
                        <span
                          style={{
                            fontSize: '14px',
                            fontWeight: '600',
                            color: 'var(--gold2)',
                            cursor: 'pointer',
                            textDecoration: 'underline'
                          }}
                          onClick={(e) => {
                            e.stopPropagation();
                            navigate(`/cases/${caseItem.case_number}`);
                          }}
                        >
                          {caseItem.case_number}
                        </span>
                        <span style={{
                          padding: '2px 8px',
                          background: getStatusColor(caseItem.status),
                          color: '#0a0e1a',
                          borderRadius: '12px',
                          fontSize: '11px',
                          fontWeight: '500'
                        }}>
                          {caseItem.status}
                        </span>
                        <span style={{ fontSize: '12px', color: 'var(--text3)' }}>
                          {caseItem.case_type}
                        </span>
                      </div>
                      <div style={{ fontSize: '14px', fontWeight: '500', color: 'var(--text)', marginBottom: '4px' }}>
                        {caseItem.title}
                      </div>
                      <div style={{ fontSize: '12px', color: 'var(--text3)' }}>
                        Citizen: {caseItem.citizen_id?.name || 'Unknown'} •
                        Lawyer: {caseItem.lawyer_id?.name || 'Unassigned'} •
                        Judge: {caseItem.judge_id?.name || 'Unassigned'}
                      </div>
                    </div>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setReassignData({ caseId: caseItem._id, judgeId: caseItem.judge_id?._id || '', reason: '' });
                        setShowReassign(true);
                      }}
                      style={{
                        padding: '6px 12px',
                        background: 'var(--gold-dim)',
                        border: '1px solid rgba(200,164,74,0.3)',
                        color: 'var(--gold2)',
                        borderRadius: '6px',
                        fontSize: '12px',
                        fontWeight: '500',
                        cursor: 'pointer'
                      }}
                    >
                      🔄 Reassign
                    </button>
                  </div>
                  {caseItem.next_hearing && (
                    <div style={{ fontSize: '12px', color: 'var(--amber)', marginTop: '8px' }}>
                      📅 Next Hearing: {new Date(caseItem.next_hearing).toLocaleDateString()} at {caseItem.next_hearing_time || '10:00 AM'}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Judge Profiles Panel */}
      <div className="panel">
        <div className="panel-header">
          <div className="panel-title">👨‍⚖️ District Judges</div>
        </div>
        <div className="panel-body">
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '16px' }}>
            {judges.map((judge) => (
              <div
                key={judge._id}
                style={{
                  padding: '16px',
                  border: '1px solid var(--border)',
                  borderRadius: '8px',
                  background: 'var(--bg3)',
                  cursor: 'pointer',
                  transition: 'all 0.15s'
                }}
                onMouseOver={(e) => e.target.style.borderColor = 'var(--teal)'}
                onMouseOut={(e) => e.target.style.borderColor = 'var(--border)'}
                onClick={() => navigate(`/judges/${judge._id}`)}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '12px' }}>
                  <div style={{
                    width: '40px',
                    height: '40px',
                    borderRadius: '50%',
                    background: 'var(--teal-dim)',
                    border: '2px solid var(--teal)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '16px',
                    fontWeight: '600',
                    color: 'var(--teal)'
                  }}>
                    {judge.name.split(' ').map(n => n[0]).join('')}
                  </div>
                  <div>
                    <div style={{ fontSize: '16px', fontWeight: '600', color: 'var(--text)' }}>
                      {judge.name}
                    </div>
                    <div style={{ fontSize: '12px', color: 'var(--text3)' }}>
                      Judge ID: {judge.judgeId}
                    </div>
                  </div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', fontSize: '12px' }}>
                  <div>
                    <span style={{ color: 'var(--text3)' }}>Efficiency:</span>
                    <span style={{ color: 'var(--teal)', fontWeight: '600' }}> {judge.efficiency_score}%</span>
                  </div>
                  <div>
                    <span style={{ color: 'var(--text3)' }}>Cases:</span>
                    <span style={{ color: 'var(--gold)', fontWeight: '600' }}> {judge.cases_completed || 0} completed</span>
                  </div>
                  <div>
                    <span style={{ color: 'var(--text3)' }}>Pending:</span>
                    <span style={{ color: 'var(--amber)', fontWeight: '600' }}> {judge.cases_pending || 0}</span>
                  </div>
                  <div>
                    <span style={{ color: 'var(--text3)' }}>Court:</span>
                    <span style={{ color: 'var(--text2)', fontWeight: '500' }}> {judge.court}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Reassign Modal */}
      {showReassign && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(0,0,0,0.5)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000
        }}>
          <div style={{
            background: 'var(--surface)',
            border: '1px solid var(--border)',
            borderRadius: '12px',
            padding: '24px',
            width: '100%',
            maxWidth: '400px'
          }}>
            <h3 style={{ margin: '0 0 16px', fontSize: '18px', color: 'var(--text)' }}>
              🔄 Reassign Case
            </h3>
            <div style={{ marginBottom: '16px' }}>
              <label style={{ display: 'block', fontSize: '12px', color: 'var(--text2)', marginBottom: '6px' }}>
                Select New Judge
              </label>
              <select
                className="form-select"
                value={reassignData.judgeId}
                onChange={(e) => setReassignData({ ...reassignData, judgeId: e.target.value })}
              >
                <option value="">Choose a judge...</option>
                {judges.map(j => (
                  <option key={j._id} value={j._id}>
                    {j.name} (Efficiency: {j.efficiency_score}%)
                  </option>
                ))}
              </select>
            </div>
            <div style={{ marginBottom: '20px' }}>
              <label style={{ display: 'block', fontSize: '12px', color: 'var(--text2)', marginBottom: '6px' }}>
                Reason for Reassignment
              </label>
              <textarea
                className="form-textarea"
                value={reassignData.reason}
                onChange={(e) => setReassignData({ ...reassignData, reason: e.target.value })}
                placeholder="Enter reason..."
                style={{ minHeight: '80px' }}
              />
            </div>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                onClick={handleReassign}
                className="btn btn-gold"
                style={{ flex: 1 }}
                disabled={!reassignData.judgeId || !reassignData.reason.trim()}
              >
                ✓ Confirm Reassignment
              </button>
              <button
                onClick={() => setShowReassign(false)}
                className="btn btn-outline"
                style={{ flex: 1 }}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}