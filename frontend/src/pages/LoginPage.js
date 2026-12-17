import ThemeToggle, { Icon } from '../components/ThemeToggle';
import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Spinner } from '../components/UI';
import api from '../utils/api';

const ROLES = [{value:'citizen',icon:'folder',label:'Citizen'},{value:'lawyer',icon:'scales',label:'Lawyer'}];

const EMPTY_REGISTER = {
  role: 'citizen', name: '', email: '', password: '', confirm: '', phone: '',
  aadhaar: '', address: '',
  specialization: 'Criminal', experience_years: '', fees: '', barCouncilId: '',
  court: 'Chennai District Court', district: 'Chennai', judgeId: '',
};

/* ── Shared shell: hero + card ────────────────────────────────── */
function AuthShell({ children, wide, split }) {
  const wrapClass = split ? 'account-wrap-split' : wide ? 'account-wrap account-wrap-wide' : 'account-wrap';
  return (
    <div className="auth-page">
      <header className="auth-top">
        <div className="auth-top-brand">
          <Icon name="court" />
          <span>Case<b>Match</b></span>
        </div>
        <div className="auth-top-chip">Case management</div>
        <ThemeToggle />
      </header>

      <div className={wrapClass}>
        <main className="auth-main">
          {split ? <div className="auth-split">{children}</div> : <div className={`auth-card${wide ? ' auth-card-wide' : ''}`}>{children}</div>}
        </main>
      </div>

      <footer className="auth-bottom">CaseMatch · Judicial case management</footer>
    </div>
  );
}

function CardHeader({ title, subtitle }) {
  return (
    <div className="auth-card-head">
      <h2>{title}</h2>
      <p>{subtitle}</p>
    </div>
  );
}

function ErrorBox({ error }) {
  if (!error) return null;
  return <div role="alert" className="auth-error">⚠ {error}</div>;
}

function Field({ label, children }) {
  const id = React.useId();
  return (
    <div className="auth-field">
      <label htmlFor={id}>{label}</label>
      <div className="auth-input-wrap">
        {React.Children.map(children, child => React.isValidElement(child) && ['input', 'select'].includes(child.type) ? React.cloneElement(child, { id }) : child)}
      </div>
    </div>
  );
}

function LoadingOverlay({ show }) {
  if (!show) return null;
  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(5,8,16,0.6)', backdropFilter: 'blur(2px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 999 }}>
      <Spinner />
    </div>
  );
}

/* ── Login + Create Account ───────────────────────────────────── */
export default function LoginPage() {
  const navigate = useNavigate();
  const { login, register } = useAuth();
  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [form, setForm] = useState({ email: '', password: '' });
  const [showPw, setShowPw] = useState(false);
  const [reg, setReg] = useState(EMPTY_REGISTER);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const setR = (k) => (e) => setReg((r) => ({ ...r, [k]: e.target.value }));

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(form.email, form.password);
      navigate('/dashboard');
    } catch (err) {
      setError(err.response?.data?.message || 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setError('');
    if (reg.password !== reg.confirm) return setError('Passwords do not match');
    if (reg.role === 'citizen' && reg.aadhaar && !/^\d{12}$/.test(reg.aadhaar)) return setError('Aadhaar must be 12 digits');

    const { confirm, ...data } = reg;
    if (data.experience_years) data.experience_years = Number(data.experience_years);
    if (data.fees) data.fees = Number(data.fees);

    setLoading(true);
    try {
      await register(data);
      navigate('/dashboard');
    } catch (err) {
      setError(err.response?.data?.message || 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  const switchMode = (m) => { setMode(m); setError(''); };
  const isCourtStaff = ['judge', 'court_manager', 'principal_judge'].includes(reg.role);

  if (mode === 'login') {
    return (
      <AuthShell split>
        <section className="auth-card">
          <CardHeader title="Welcome back" subtitle="Sign in to continue to your court workspace." />
          <ErrorBox error={error} />

          <form onSubmit={handleLogin}>
            <Field label="Email address">
              <input className="auth-input" type="email" placeholder="you@example.com" autoComplete="email"
                value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required disabled={loading} />
            </Field>
            <Field label="Password">
              <input className="auth-input" type={showPw ? 'text' : 'password'} placeholder="Enter your password" autoComplete="current-password"
                value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required disabled={loading} />
              <button type="button" className="auth-pw-toggle" onClick={() => setShowPw((v) => !v)} aria-label={showPw ? "Hide password" : "Show password"}>
                {showPw ? 'Hide' : 'Show'}
              </button>
            </Field>

            <button type="submit" className="auth-btn-primary" disabled={loading}>
              {loading ? 'Signing in…' : 'Sign in →'}
            </button>
          </form>

          <div className="account-links"><span>New to CaseMatch?</span>
            <button type="button" className="text-action" onClick={() => switchMode('register')}>
              Create an account
            </button>
          </div>
        </section>

        <section className="auth-card">
          <DemoDirectoryCard />
        </section>

        <LoadingOverlay show={loading} />
      </AuthShell>
    );
  }

  return (
    <AuthShell wide>
      <CardHeader title="Create your account" subtitle="Choose your role and fill in a few details." />
      <ErrorBox error={error} />

      <form onSubmit={handleRegister}>
        <div className="auth-field">
          <label>I am a</label>
          <div className="auth-roles">
            {ROLES.map((r) => (
              <button key={r.value} type="button"
                className={`auth-role${reg.role === r.value ? ' active' : ''}`}
                onClick={() => setReg((x) => ({ ...x, role: r.value }))}>
                <span className="auth-role-icon"><Icon name={r.icon} /></span>
                {r.label}
              </button>
            ))}
          </div>
        </div>

        <div className="auth-grid">
          <Field label="Full name">
            <input className="auth-input" value={reg.name} onChange={setR('name')} required />
          </Field>
          <Field label="Phone">
            <input className="auth-input" value={reg.phone} onChange={setR('phone')} />
          </Field>
        </div>
        <Field label="Email address">
          <input className="auth-input" type="email" value={reg.email} onChange={setR('email')} required />
        </Field>
        <div className="auth-grid">
          <Field label="Password">
            <input className="auth-input" type="password" value={reg.password} onChange={setR('password')} required minLength={6} placeholder="Min. 6 characters" />
          </Field>
          <Field label="Confirm password">
            <input className="auth-input" type="password" value={reg.confirm} onChange={setR('confirm')} required minLength={6} />
          </Field>
        </div>

        {reg.role === 'citizen' && (
          <div className="auth-grid">
            <Field label="Aadhaar number">
              <input className="auth-input" value={reg.aadhaar} onChange={setR('aadhaar')} placeholder="12 digits" />
            </Field>
            <Field label="Address">
              <input className="auth-input" value={reg.address} onChange={setR('address')} />
            </Field>
          </div>
        )}

        {reg.role === 'lawyer' && (
          <div className="auth-grid">
            <Field label="Specialization">
              <select className="auth-input" value={reg.specialization} onChange={setR('specialization')}>
                {['Criminal', 'Civil', 'Family', 'Property', 'Labour', 'Traffic', 'Other'].map((s) => <option key={s}>{s}</option>)}
              </select>
            </Field>
            <Field label="Bar Council ID">
              <input className="auth-input" value={reg.barCouncilId} onChange={setR('barCouncilId')} />
            </Field>
            <Field label="Experience (years)">
              <input className="auth-input" type="number" min="0" value={reg.experience_years} onChange={setR('experience_years')} />
            </Field>
            <Field label="Fees (₹)">
              <input className="auth-input" type="number" min="0" value={reg.fees} onChange={setR('fees')} />
            </Field>
          </div>
        )}

        {isCourtStaff && (
          <div className="auth-grid">
            <Field label="Court">
              <input className="auth-input" value={reg.court} onChange={setR('court')} />
            </Field>
            <Field label="District">
              <input className="auth-input" value={reg.district} onChange={setR('district')} />
            </Field>
            {reg.role === 'judge' && (
              <Field label="Judge ID">
                <input className="auth-input" value={reg.judgeId} onChange={setR('judgeId')} />
              </Field>
            )}
          </div>
        )}

        <button type="submit" className="auth-btn-primary" disabled={loading}>
          {loading ? 'Creating account…' : 'Create account →'}
        </button>
      </form>

      <button type="button" className="auth-btn-ghost" style={{ marginTop: 12 }} onClick={() => switchMode('login')}>
        ← Back to sign in
      </button>
      <LoadingOverlay show={loading} />
    </AuthShell>
  );
}

/* ── Quick Login (demo accounts) ──────────────────────────────── */
const DEMO_ROLES = [
  ['citizen', 'folder', 'Citizen', 'Create filings and track your cases.'],
  ['lawyer', 'scales', 'Lawyer / Advocate', 'Accept requests and submit client filings.'],
  ['registry', 'court', 'Court Registry / Scrutiny', 'Check filings, register cases and generate recommendations.'],
  ['authority', 'inbox', 'Competent Judicial Authority', 'Review conflicts and explicitly approve allocations.'],
  ['judge', 'scales', 'Judge', 'View assigned cases, conduct hearings and record orders.'],
  ['authorized_filer', 'file', 'Authorized Filer', 'Submit and track authorized filings.'],
];

function DemoDirectoryCard({ showBack = false }) {
  const navigate = useNavigate();
  const { demoLogin } = useAuth();
  const [accounts, setAccounts] = useState([]);
  const [judge, setJudge] = useState('');
  const [loading, setLoading] = useState(true);
  const [signingIn, setSigningIn] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    api.get('/auth/demo-accounts').then(r => {
      setAccounts(r.data.data);
      const judges = r.data.data.filter(a => a.role === 'judge');
      setJudge(judges[0]?.email || '');
    }).catch(e => setError(e.response?.data?.message || 'Could not load demo accounts. Start the backend and retry.'))
      .finally(() => setLoading(false));
  }, []);
  const signIn = async account => {
    setSigningIn(true); setError('');
    try {
      const u = await demoLogin(account.email);
      navigate(u.role === 'registry' ? '/registry' : u.role === 'authority' ? '/authority' : u.role === 'judge' ? '/my-cases' : '/dashboard');
    } catch (e) { setError(e.response?.data?.message || 'Demo login failed. Please retry.'); }
    finally { setSigningIn(false); }
  };
  return <>
    <CardHeader title="Demo Login" subtitle="Choose a Demo Role to Enter" />
    <ErrorBox error={error} />
    {loading ? <Spinner /> : <div className="demo-directory">
      {DEMO_ROLES.map(([role, icon, title, description]) => {
        const group = accounts.filter(a => a.role === role);
        const account = role === 'judge' ? group.find(a => a.email === judge) : group[0];
        return <section key={role} className="demo-entry"><div>
          <h3 className="demo-role-title"><Icon name={icon} />{title}</h3>
          <p style={{ fontSize: 12, color: 'var(--text2)', lineHeight: 1.45 }}>{description}</p>
          {role === 'judge' && <label style={{ display: 'block', marginBottom: 4 }}>Judge account
            <select className="auth-input" aria-label="Judge account" value={judge} disabled={signingIn} onChange={e => setJudge(e.target.value)}>
              {!group.length && <option value="">No judges currently available</option>}
              {group.map(a => <option key={a._id} value={a.email}>{a.judge_id} · {a.court}</option>)}
            </select>
          </label>}
          <p style={{ fontSize: 11, overflowWrap: 'anywhere', marginTop: 4 }}>{account?.email || 'Demo account has not been set up yet.'}</p>
          </div><button type="button" aria-label={`Enter as ${title}`} className="btn btn-outline btn-sm" disabled={!account || signingIn} onClick={() => signIn(account)}>Enter →</button>
        </section>;
      })}
    </div>}
    {!loading && !error && !accounts.length && <p>No demo accounts are available.</p>}
    <p className="auth-foot" style={{ marginBottom: showBack ? 10 : 0 }}>Your account determines which cases and courts you can access.</p>
    {showBack && <button type="button" className="auth-btn-ghost" onClick={() => navigate('/')}>← Back to normal login</button>}
    <LoadingOverlay show={signingIn} />
  </>;
}

export function QuickLoginPage() {
  return <AuthShell wide><DemoDirectoryCard showBack /></AuthShell>;
}
