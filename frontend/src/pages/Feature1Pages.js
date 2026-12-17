import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Panel, Spinner, Badge } from '../components/UI';
import { useAuth } from '../context/AuthContext';
import api from '../utils/api';
import './Feature1.css';
const FIELDS=['parties','witnesses','documents','issues','charges','expert_evidence','related_cases','stage_code'];
const LIMITS=[10000,10000,100000,1000,1000,1,1000,3];
const CHECKS=['filing','documents','fees','category','route','competence'];
const editable=c=>['DRAFT','DEFECTS_RETURNED'].includes(c.workflow_status||c.status);
const message=e=>e.response?.data?.message||e.message||'Unable to complete request. Check the API connection and retry.';
function ErrorBox({error}){return error?<div className="f1-error" role="alert">{error}</div>:null;}
function Field({label,children}){return <label className="f1-field"><span>{label}</span>{children}</label>;}
function Input({label,value,onChange,type='text',...props}){return <Field label={label}><input {...props} type={type} value={value??''} onChange={e=>onChange(e.target.value)}/></Field>;}
function Button({children,onClick,disabled=false,kind=''}){return <button type="button" className={'btn '+(kind||'btn-outline')} disabled={disabled} onClick={onClick}>{children}</button>;}
function useCatalog(){const [catalog,set]=useState(null);const [error,setError]=useState('');useEffect(()=>{api.get('/feature1/catalog').then(r=>set(r.data.data)).catch(e=>setError(message(e)));},[]);return {catalog,error};}
export function FeatureHome() {
  const { user } = useAuth();
  const legacy = ['court_manager', 'principal_judge'].includes(user.role);
  const destination = {
    registry: ['/registry', 'Review filings'],
    authority: ['/authority', 'Review recommendations'],
    citizen: ['/file-case', 'File a case'],
    authorized_filer: ['/file-case', 'Create a filing'],
    lawyer: ['/case-requests', 'Review client requests'],
    judge: ['/my-cases', 'View assigned cases'],
  }[user.role];
  return <div className="dashboard">
    <section className="docket-intro">
      <div><p className="overline">Case allocation</p><h2>Judicial workspace</h2>
      <p>Synthetic judicial demonstration. Follow a filing from registry verification to an authorized judge assignment.</p></div>
      {destination && <Link className="btn btn-gold" to={destination[0]}>{destination[1]} →</Link>}
    </section>
    <div className="dashboard-columns">
      <Panel title="Case lifecycle"><ol className="case-steps">
        {['Submit case', 'Registry verification', 'Scrutiny and complexity verification', 'Judge recommendation', 'Authorized allocation approval', 'Assigned case'].map(stage => <li key={stage}>{stage}</li>)}
      </ol></Panel>
      <div className="gap-y"><Panel title="Recommendation and allocation"><p>Registry staff review the suggested classification. A decision tree estimates complexity, and ranking compares eligible judges within one authorized court group.</p><p>The judicial authority reviews the recommendation and approves allocation. Assigned judges manage hearings and final orders.</p></Panel>
</div>
    </div>
    {legacy && <Panel title="Legacy account"><p>This account has no new registry or authority permissions. Contact your administrator if you need access to a review queue.</p></Panel>}
  </div>;
}
const emptyForm=()=>({title:'',description:'',case_type:'Other',district:'CHENNAI',requested_court_id:'',category:'',subcategory:'',proceeding:'ORIGINAL',police_station_code:'',claim_value_inr:'',original_case_id:'',original_order_ref:'',statutory_provisions:'',complexity_inputs:Object.fromEntries(FIELDS.map(k=>[k,'']))});
function normalize(form){const x={...form};if(x.claim_value_inr==='')x.claim_value_inr=null;else if(x.claim_value_inr!==null)x.claim_value_inr=Number(x.claim_value_inr);if(FIELDS.every(k=>x.complexity_inputs?.[k]===''||x.complexity_inputs?.[k]===undefined))delete x.complexity_inputs;else x.complexity_inputs=Object.fromEntries(FIELDS.map(k=>[k,x.complexity_inputs[k]===''?null:Number(x.complexity_inputs[k])]));return x;}
function FilingFields({form,set,catalog,registry=false,showComplexity=true}){
 const change=(k,v)=>set(prev=>({...prev,[k]:v}));const categories=[...new Set(catalog.categories.map(c=>c.category))];
 const subs=catalog.categories.filter(c=>c.category===form.category);
 return <div className="f1-grid">
 {!registry&&<><Input label="Case title" value={form.title} onChange={v=>change('title',v)} maxLength={200} required/><Field label="Case summary"><textarea rows={4} maxLength={10000} value={form.description} onChange={e=>change('description',e.target.value)} required/></Field></>}
 <Field label={registry?'Verified court':'Requested court (registry must verify)'}><select value={(registry?form.court_id:form.requested_court_id)||''} onChange={e=>change(registry?'court_id':'requested_court_id',e.target.value)} required><option value="">Select court</option>{catalog.courts.map(c=><option key={c.court_id} value={c.court_id}>{c.court_id} · {c.allocation_mode}</option>)}</select></Field>
 <Field label={registry?'Verified category':'Proposed category'}><select value={form.category||''} onChange={e=>set(p=>({...p,category:e.target.value,subcategory:''}))}><option value="">Select category</option>{categories.map(c=><option key={c}>{c}</option>)}</select></Field>
 <Field label="Subcategory"><select value={form.subcategory||''} onChange={e=>{const c=subs.find(s=>s.subcategory===e.target.value);set(p=>({...p,subcategory:e.target.value,proceeding:c?.proceeding||'ORIGINAL'}));}}><option value="">Select subcategory</option>{subs.map(c=><option key={c.category_id}>{c.subcategory}</option>)}</select></Field>
 <Field label="Proceeding"><select value={form.proceeding} onChange={e=>change('proceeding',e.target.value)}><option>ORIGINAL</option><option>APPEAL</option></select></Field>
 <Input label="Statutory provisions or jurisdiction notes" value={form.statutory_provisions} onChange={v=>change('statutory_provisions',v)}/>
 <Input label="Claim value INR (blank if unknown/not applicable)" type="number" min={0} value={form.claim_value_inr} onChange={v=>change('claim_value_inr',v)}/>
 <Input label="Police station code (magistrate route)" value={form.police_station_code} onChange={v=>change('police_station_code',v)}/>
 {form.proceeding==='APPEAL'&&<><Input label="Original proceeding case ID" value={form.original_case_id} onChange={v=>change('original_case_id',v)}/><Input label="Original final order reference" value={form.original_order_ref} onChange={v=>change('original_order_ref',v)}/></>}
 {showComplexity&&<><div className="f1-wide"><h3>{registry?'Verify complexity inputs':'Complexity inputs (optional until scrutiny)'}</h3><p>Blank means unknown. Expert evidence: 0=no, 1=yes. Stage: 0=filing, 1=evidence, 2=arguments, 3=other.</p></div>
 {FIELDS.map((k,i)=><Input key={k} label={k.replaceAll('_',' ')} type="number" min={0} max={LIMITS[i]} step={1} value={form.complexity_inputs?.[k]} onChange={v=>set(p=>({...p,complexity_inputs:{...p.complexity_inputs,[k]:v}}))}/>)}
 </>}
 </div>;
}
function History({c}){return <details><summary>Status timeline</summary><ol className="f1-timeline">{(c.status_history||[]).map((h,i)=><li key={i}><strong>{h.status}</strong> · {new Date(h.time).toLocaleString()}<p>{h.reason}</p></li>)}</ol></details>;}
function Documents({c,refresh,canEdit=false,run}){
 const [file,setFile]=useState(null);
 const upload=()=>run(async()=>{if(!file)throw Error('Choose a file');const content=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result).split(',')[1]);r.onerror=reject;r.readAsDataURL(file);});await api.post(`/cases/${c._id}/documents`,{filename:file.name,mimetype:file.type||'text/plain',content_base64:content,caseVersion:c.version});setFile(null);await refresh();});
 const download=d=>run(async()=>{const r=await api.get(`/cases/${c._id}/documents/${d._id}`,{responseType:'blob'});const url=URL.createObjectURL(r.data);const a=document.createElement('a');a.href=url;a.download=d.originalname;a.click();URL.revokeObjectURL(url);});
 return <div className="gap-y"><h3>Authorized documents</h3>{!(c.documents||[]).length&&<p>No attachments.</p>}{(c.documents||[]).map(d=><Button key={d._id} onClick={()=>download(d)}>{d.originalname}</Button>)}{canEdit&&<><Field label="Private attachment (PDF or text, max 2 MB)"><input type="file" accept=".pdf,.txt" onChange={e=>setFile(e.target.files[0])}/></Field><Button disabled={!file} onClick={upload}>Attach document</Button></>}</div>;
}
const SAMPLE_PRESETS = [
  {
    id: 'SIM-CIVIL_TRIAL',
    label: 'Civil — Property boundary dispute (Ranked)',
    title: 'A. Raman v. S. Iyer — boundary and access dispute',
    description: 'A. Raman alleges that a rebuilt compound wall on S. Iyer’s adjoining plot in Velachery blocks their shared access strip. Raman seeks a boundary declaration and an injunction.',
    case_type: 'Civil',
    requested_court_id: 'SIM-CIVIL_TRIAL',
    category: 'CIVIL',
    subcategory: 'property dispute',
    proceeding: 'ORIGINAL',
    statutory_provisions: 'Adjoining residential plots in Velachery, Chennai. Sale deeds and a survey sketch identify the disputed boundary.',
    claim_value_inr: '2500000',
    police_station_code: '',
    committal_verified: false,
    committal_order_ref: '',
    complexity_inputs: { parties: 2, witnesses: 3, documents: 8, issues: 3, charges: 0, expert_evidence: 1, related_cases: 0, stage_code: 0 },
    jurisdiction_basis: {
      territorial: 'Velachery, Chennai.',
      subject: 'Civil property boundary and access dispute.',
      monetary: 'Recorded valuation: INR 2500000.',
      competence: 'Original civil trial group.',
    },
    reviewReason: 'Reviewed the filing, jurisdiction and complexity particulars.',
    sampleDocument: true,
  },
  {
    id: 'SIM-MAG-EG-II',
    label: 'Criminal — Magistrate theft (Fixed roster)',
    title: 'State v. K. Sundar — Egmore residential theft',
    description: 'Complainant reports theft of household electronics and cash from a locked residence under D-1 police station limits in Egmore, Chennai. Recovery mahazar and witness statements are enclosed.',
    case_type: 'Criminal',
    requested_court_id: 'SIM-MAG-EG-II',
    category: 'CRIMINAL',
    subcategory: 'theft',
    proceeding: 'ORIGINAL',
    statutory_provisions: 'Cognizable theft offence triable by Judicial Magistrate within D-1 station jurisdiction, Chennai.',
    claim_value_inr: '',
    police_station_code: 'D-1',
    committal_verified: false,
    committal_order_ref: '',
    complexity_inputs: { parties: 2, witnesses: 2, documents: 4, issues: 1, charges: 1, expert_evidence: 0, related_cases: 0, stage_code: 0 },
    jurisdiction_basis: {
      territorial: 'D-1 police station limits, Egmore, Chennai.',
      subject: 'Criminal theft trial within magistrate jurisdiction.',
      monetary: 'Not applicable — criminal magistrate proceeding.',
      competence: 'Designated magistrate court SIM-MAG-EG-II.',
    },
    reviewReason: 'Verified police station D-1 jurisdiction, magistrate route and complexity particulars.',
    sampleDocument: false,
  },
  {
    id: 'SIM-SESSIONS_TRIAL',
    label: 'Sessions — Robbery with committal (Ranked)',
    title: 'State v. M. Karthik — highway robbery committal',
    description: 'Committed sessions case alleging organized highway robbery near Guindy, Chennai with recovered articles, forensic report and ten prosecution witnesses.',
    case_type: 'Criminal',
    requested_court_id: 'SIM-SESSIONS_TRIAL',
    category: 'SESSIONS',
    subcategory: 'robbery',
    proceeding: 'ORIGINAL',
    statutory_provisions: 'Sessions-triable robbery offence committed for trial after magistrate committal scrutiny in Chennai.',
    claim_value_inr: '',
    police_station_code: '',
    committal_verified: true,
    committal_order_ref: 'COMM-CHN-2026-041',
    complexity_inputs: { parties: 4, witnesses: 10, documents: 35, issues: 4, charges: 3, expert_evidence: 1, related_cases: 1, stage_code: 1 },
    jurisdiction_basis: {
      territorial: 'Chennai sessions division (Guindy occurrence).',
      subject: 'Sessions-triable robbery offence.',
      monetary: 'Not applicable — criminal sessions proceeding.',
      competence: 'Sessions trial court group following verified committal.',
    },
    reviewReason: 'Verified committal order COMM-CHN-2026-041, sessions route and complexity inputs.',
    sampleDocument: false,
  },
  {
    id: 'SIM-FAMILY_TRIAL',
    label: 'Family — Maintenance petition (Ranked)',
    title: 'R. Meena v. V. Prakash — spousal maintenance',
    description: 'Petitioner seeks monthly maintenance and interim relief in the Chennai Family Court following separation, supported by income affidavits and marriage registration records.',
    case_type: 'Family',
    requested_court_id: 'SIM-FAMILY_TRIAL',
    category: 'FAMILY',
    subcategory: 'maintenance',
    proceeding: 'ORIGINAL',
    statutory_provisions: 'Family maintenance petition within Chennai Family Court territorial and subject jurisdiction.',
    claim_value_inr: '180000',
    police_station_code: '',
    committal_verified: false,
    committal_order_ref: '',
    complexity_inputs: { parties: 2, witnesses: 4, documents: 12, issues: 3, charges: 0, expert_evidence: 0, related_cases: 0, stage_code: 0 },
    jurisdiction_basis: {
      territorial: 'Ordinary residence of parties in Chennai.',
      subject: 'Family maintenance proceeding.',
      monetary: 'Annualized claim basis: INR 180000.',
      competence: 'Family trial court group.',
    },
    reviewReason: 'Verified family court jurisdiction, documents and complexity particulars.',
    sampleDocument: false,
  },
];
const MAG_STATION_CODES = { 'SIM-MAG-EG-II': 'D-1', 'SIM-MAG-GT-VII': 'B-2', 'SIM-MAG-SA-IX': 'J-1' };
const AUTHORITY_PREFERRED_JUDGES = ['DEMO-J003', 'DEMO-J006', 'DEMO-J007', 'DEMO-J008', 'DEMO-J009', 'DEMO-J015', 'DEMO-J012', 'DEMO-J017', 'DEMO-J019', 'DEMO-J024', 'DEMO-J025', 'DEMO-J028'];
function presetSupported(preset, catalog) {
  return Boolean(catalog?.courts?.some(c => c.court_id === preset.requested_court_id) &&
    catalog?.categories?.some(c => c.category === preset.category && c.subcategory === preset.subcategory && c.proceeding === preset.proceeding));
}
function sampleForCourt(courtId, catalog) {
  const station = MAG_STATION_CODES[courtId];
  if (station) {
    const base = SAMPLE_PRESETS.find(p => p.id === 'SIM-MAG-EG-II');
    return {
      ...base,
      requested_court_id: courtId,
      police_station_code: station,
      jurisdiction_basis: {
        ...base.jurisdiction_basis,
        territorial: `${station} police station limits, Chennai.`,
        competence: `Designated magistrate court ${courtId}.`,
      },
      reviewReason: `Verified police station ${station} jurisdiction, magistrate route and complexity particulars.`,
    };
  }
  const direct = SAMPLE_PRESETS.find(p => p.requested_court_id === courtId);
  if (direct && (!catalog || presetSupported(direct, catalog))) return direct;
  return SAMPLE_PRESETS[0];
}
function toFilingDefaults(preset) {
  return {
    ...emptyForm(),
    title: preset.title,
    description: preset.description,
    case_type: preset.case_type,
    requested_court_id: preset.requested_court_id,
    category: preset.category,
    subcategory: preset.subcategory,
    proceeding: preset.proceeding,
    statutory_provisions: preset.statutory_provisions,
    claim_value_inr: preset.claim_value_inr,
    police_station_code: preset.police_station_code,
    complexity_inputs: preset.complexity_inputs,
  };
}
function fillBlanks(current, defaults) {
 const next = {...current};
 for (const [key,value] of Object.entries(defaults)) {
  if (value && typeof value === 'object') next[key] = fillBlanks(current[key] || {}, value);
  else if (current[key] === '' || current[key] == null) next[key] = value;
 }
 return next;
}
export function FilingPage(){
 const {catalog,error:catalogError}=useCatalog();const [form,set]=useState(emptyForm);const [lawyers,setLawyers]=useState([]);const [lawyer,setLawyer]=useState('');const [error,setError]=useState('');const [busy,setBusy]=useState(false);const [created,setCreated]=useState(null);const [sampleDocument,setSampleDocument]=useState(false);const [presetId,setPresetId]=useState('SIM-CIVIL_TRIAL');
 useEffect(()=>{api.get('/lawyers').then(r=>setLawyers(r.data.data)).catch(e=>setError(message(e)));},[]);
 if(!catalog)return <><ErrorBox error={catalogError}/>{!catalogError&&<Spinner/>}</>;
 const availablePresets = SAMPLE_PRESETS.filter(p => presetSupported(p, catalog));
 const activePreset = availablePresets.find(p => p.id === presetId) || availablePresets[0] || SAMPLE_PRESETS[0];
 const hasSampleComplexity = FIELDS.every(k => form.complexity_inputs?.[k] !== '' && form.complexity_inputs?.[k] !== undefined && form.complexity_inputs?.[k] !== null);
 return <Panel title="Create filing"><p className="text-muted">Synthetic judicial demonstration. Filings are recorded in CaseMatch.</p>{!created && catalog.sample_enabled && <div className="f1-actions">{availablePresets.length > 1 && <select aria-label="Sample scenario" value={activePreset.id} onChange={e => setPresetId(e.target.value)} disabled={busy}>{availablePresets.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}</select>}<Button disabled={busy} onClick={() => {
  if (!presetSupported(activePreset, catalog)) {
   setError('The selected sample filing route is unavailable in this catalog.');
   return;
  }
  if ((form.requested_court_id && form.requested_court_id!==activePreset.requested_court_id) ||
      (form.category && form.category!==activePreset.category) || (form.subcategory && form.subcategory!==activePreset.subcategory) || form.proceeding!==activePreset.proceeding) {
   setError('Selected route fields conflict with this sample scenario. Clear them or pick the matching scenario.');
   return;
  }
  set(prev=>fillBlanks(prev,toFilingDefaults(activePreset)));
  setSampleDocument(Boolean(activePreset.sampleDocument));
  setError('');
 }}>Use Sample Data</Button></div>}<ErrorBox error={error}/>{created?<><p>Filing reference: {created.filing_reference}</p><p>{lawyer?'Your optional lawyer request is pending.':created.status==='DRAFT'?'Draft saved. Open My cases to attach documents and submit.':'Submitted to registry for verification.'}</p><Link className="btn btn-gold" to="/my-cases">View case timeline</Link></>:<form onSubmit={async e=>{e.preventDefault();setBusy(true);setError('');try{const body={...normalize(form),submitNow:!lawyer && e.nativeEvent?.submitter?.value!=='draft',sampleDocument};if(lawyer)body.lawyer_id=lawyer;const r=await api.post('/cases',body);setCreated(r.data.data);}catch(e){setError(message(e));}finally{setBusy(false);}}}><FilingFields form={form} set={set} catalog={catalog} showComplexity={false}/><details><summary>Optional lawyer</summary><Field label="Optional lawyer"><select value={lawyer} onChange={e=>setLawyer(e.target.value)}><option value="">Direct filing — no lawyer request</option>{lawyers.map(l=><option key={l._id} value={l._id}>{l.source === 'SYNTHETIC' ? 'Test advocate' : l.name} · {l.specialization||'Advocate'}</option>)}</select></Field></details>{sampleDocument&&<p>Attachment: Property exhibit index.txt</p>}{hasSampleComplexity&&<p className="text-muted">Complexity inputs prepared (8/8 fields) for registry scrutiny.</p>}<button className="btn btn-gold" disabled={busy}>{busy?'Saving…':lawyer?'Send lawyer request':'Submit Case'}</button>{!lawyer&&<details><summary>Attach your own documents</summary><p>Save a draft to attach private PDF or text files before submission.</p><button className="btn btn-outline" type="submit" value="draft" disabled={busy}>Save draft for attachments</button></details>}</form>}</Panel>;
}
export function PartyCases({requests=false}){
 const {user}=useAuth();const {catalog,error:catalogError}=useCatalog();const [cases,setCases]=useState([]);const [selected,setSelected]=useState(null);const [form,setForm]=useState(null);const [error,setError]=useState('');const [busy,setBusy]=useState(false);const [loading,setLoading]=useState(true);const [lawyerId,setLawyerId]=useState('');const [lawyers,setLawyers]=useState([]);const [why,setWhy]=useState('');
 const load=useCallback(async()=>{const r=await api.get(requests?'/cases/requests':'/cases');setCases(r.data.data);setSelected(p=>p?r.data.data.find(c=>c._id===p._id)||null:null);},[requests]);
 useEffect(()=>{load().catch(e=>setError(message(e))).finally(()=>setLoading(false));api.get('/lawyers').then(r=>setLawyers(r.data.data)).catch(()=>{});},[load]);
 async function run(fn){setBusy(true);setError('');try{await fn();}catch(e){setError(message(e));}finally{setBusy(false);}}
 const choose=c=>{setSelected(c);setForm({...emptyForm(),...Object.fromEntries(Object.keys(emptyForm()).map(k=>[k,c[k]??emptyForm()[k]]))});};
 const c=selected;const canEdit=c&&editable(c)&&(user.role!=='lawyer'||c.lawyer_request_status==='ACCEPTED');
 return <div className="f1-columns"><Panel title={requests?'Client case requests':'My cases'}><ErrorBox error={error||catalogError}/>{loading?<Spinner/>:!cases.length?<p>{error ? null : 'No cases found.'}</p>:<div className="gap-y">{cases.map(x=><Button key={x._id} onClick={()=>choose(x)}><span>{x.title} · {x.workflow_status||x.status}<br/><small>{x.case_number||x.filing_reference}</small></span></Button>)}</div>}{user.role==='citizen'&&<Link className="btn btn-gold" to="/file-case">New filing</Link>}</Panel>
 {c&&<Panel title={c.title}><fieldset disabled={busy} className="f1-fieldset"><p><Badge>{c.workflow_status||c.status}</Badge> · Lawyer request: {c.lawyer_request_status||'Legacy'}</p><p>Case ID: {c.case_id||'Legacy'}</p><p>Allocated judge: {c.judge_id?.name||c.assigned_judge_id||'Awaiting authorized allocation'}</p>{c.defect_reasons&&<div className="f1-error">Registry defects: {c.defect_reasons}</div>}
 {canEdit&&catalog&&form?<><FilingFields form={form} set={setForm} catalog={catalog}/><div className="f1-actions"><Button onClick={()=>run(async()=>{await api.patch(`/cases/${c._id}`,{...normalize(form),caseVersion:c.version});await load();})}>Save corrections</Button><Button kind="btn-gold" onClick={()=>run(async()=>{if(!window.confirm('Submit the saved filing for registry scrutiny?'))return;await api.post(`/cases/${c._id}/submit`,{caseVersion:c.version});await load();})}>Submit saved filing</Button></div></>:<p>{c.description}</p>}
 {requests&&<><Input label="Reason for declining request" value={why} onChange={setWhy}/><div className="f1-actions"><Button onClick={()=>run(async()=>{await api.patch(`/cases/${c._id}/lawyer-accept`,{});await load();})}>Accept request</Button><Button onClick={()=>run(async()=>{await api.patch(`/cases/${c._id}/lawyer-reject`,{reason:why});await load();})}>Decline request</Button></div></>}
 {user.role==='citizen'&&(c.workflow_status||c.status)==='DRAFT'&&<><Field label="Request another lawyer"><select value={lawyerId} onChange={e=>setLawyerId(e.target.value)}><option value="">Select lawyer</option>{lawyers.map(l=><option key={l._id} value={l._id}>{l.source === 'SYNTHETIC' ? 'Test advocate' : l.name}</option>)}</select></Field><Button disabled={!lawyerId} onClick={()=>run(async()=>{await api.post(`/cases/${c._id}/request-lawyer`,{lawyer_id:lawyerId,caseVersion:c.version});await load();})}>Send lawyer request</Button></>}
 <Documents c={c} refresh={load} canEdit={canEdit} run={run}/><History c={c}/>{c.case_number&&<Link to={'/cases/'+encodeURIComponent(c.case_number)}>View hearings and final order</Link>}{c.judgment&&<p><strong>Final order:</strong> {c.judgment}</p>}
 </fieldset></Panel>}</div>;
}
function ReviewEditor({c,catalog,run,refresh}){
 const [form,set]=useState(()=>({...emptyForm(),...c,court_id:c.court_id||c.requested_court_id,complexity_inputs:c.complexity_inputs||emptyForm().complexity_inputs,scrutiny_checklist:c.scrutiny_checklist||{},jurisdiction_basis:c.jurisdiction_basis||{},committal_verified:c.committal_verified||false,committal_order_ref:c.committal_order_ref||''}));
 const [why,setWhy]=useState('');const [recommendation,setRecommendation]=useState(null);
 const intake=c.status==='SUBMITTED';
 function fillReview() {
  if(intake){set(prev=>({...prev,scrutiny_checklist:{...prev.scrutiny_checklist,filing:true,documents:true,fees:true}}));return;}
  const sample = sampleForCourt(form.court_id || c.requested_court_id || 'SIM-CIVIL_TRIAL', catalog);
  if (!presetSupported(sample, catalog)) return;
  const recordedClaim = form.claim_value_inr || sample.claim_value_inr;
  const monetaryEvidence = sample.category === 'CIVIL' || sample.category === 'FAMILY'
    ? (recordedClaim ? 'Recorded valuation: INR ' + recordedClaim + '.' : sample.jurisdiction_basis.monetary)
    : sample.jurisdiction_basis.monetary;
  set(prev=>({
   ...fillBlanks(prev, {
    court_id:sample.requested_court_id, category:sample.category, subcategory:sample.subcategory,
    statutory_provisions:sample.statutory_provisions, claim_value_inr:sample.claim_value_inr,
    police_station_code:sample.police_station_code, committal_order_ref:sample.committal_order_ref,
    complexity_inputs:sample.complexity_inputs,
    jurisdiction_basis:{...sample.jurisdiction_basis, monetary:monetaryEvidence}
   }),
   committal_verified: Boolean(prev.committal_verified || sample.committal_verified),
   scrutiny_checklist:Object.fromEntries(CHECKS.map(k=>[k,true]))
  }));
  setWhy(previous=>previous || sample.reviewReason);
 }
 const reviewSample = sampleForCourt(form.court_id || c.requested_court_id || 'SIM-CIVIL_TRIAL', catalog);
 const post=(action,extra={})=>run(async()=>{const r=await api.post(`/registry/cases/${c._id}/${action}`,{caseVersion:c.version,...extra});if(action==='recommend')setRecommendation(r.data.data);await refresh();});
 const submit=()=>{const keys=['court_id','category','subcategory','proceeding','police_station_code','claim_value_inr','original_case_id','original_order_ref','committal_verified','committal_order_ref','statutory_provisions','jurisdiction_basis','complexity_inputs','scrutiny_checklist'];const normalized=normalize(form);post('verify-register',{recommendNow:true,...Object.fromEntries(keys.map(k=>[k,normalized[k]])),reason:why});};
 return <div className="gap-y"><p>{c.description}</p><p>{c.case_number||c.filing_reference} · {c.status} · {c.rule_version||'Unverified route'}</p><Documents c={c} refresh={refresh} run={run}/><History c={c}/>
 {intake&&<><h3>Registry verification</h3>{catalog.sample_enabled&&<Button onClick={fillReview}>Use Sample Data</Button>}
 {['filing','documents','fees'].map(k=><label key={k}><input type="checkbox" checked={!!form.scrutiny_checklist[k]} onChange={e=>set(p=>({...p,scrutiny_checklist:{...p.scrutiny_checklist,[k]:e.target.checked}}))}/> {k} checked</label>)}
 <Button kind="btn-gold" onClick={()=>post('start',{intakeChecks:Object.fromEntries(['filing','documents','fees'].map(k=>[k,!!form.scrutiny_checklist[k]]))})}>Verify &amp; Forward</Button></>}
 {c.status==='UNDER_SCRUTINY'&&<>{c.category_suggestion&&<div className="demo-banner">Suggestion: {c.category_suggestion.suggested_category} · model score {c.category_suggestion.model_score.toFixed(3)}. This is not calibrated certainty. Confirm or correct the category below.</div>}<FilingFields form={form} set={set} catalog={catalog} registry/><h3>Verified evidence and scrutiny</h3>{catalog.sample_enabled&&presetSupported(reviewSample,catalog)&&<Button onClick={fillReview}>Use Sample Data</Button>}<div className="f1-grid">{['territorial','subject','monetary','competence'].map(k=><Input key={k} label={k+' jurisdiction evidence'} value={form.jurisdiction_basis[k]} onChange={v=>set(p=>({...p,jurisdiction_basis:{...p.jurisdiction_basis,[k]:v}}))}/>)}{form.court_id==='SIM-SESSIONS_TRIAL'&&<><Input label="Committal order reference (sessions trial)" value={form.committal_order_ref} onChange={v=>set(p=>({...p,committal_order_ref:v}))}/><label><input type="checkbox" checked={form.committal_verified} onChange={e=>set(p=>({...p,committal_verified:e.target.checked}))}/> Committal order verified</label></>}{CHECKS.map(k=><label key={k}><input type="checkbox" checked={!!form.scrutiny_checklist[k]} onChange={e=>set(p=>({...p,scrutiny_checklist:{...p.scrutiny_checklist,[k]:e.target.checked}}))}/> {k} checked</label>)}</div></>}
 <Input label="Review reason / defects / referral explanation" value={why} onChange={setWhy}/><div className="f1-actions">{c.status==='UNDER_SCRUTINY'&&<Button kind="btn-gold" onClick={()=>{if(window.confirm('Register this filing and request a recommendation?'))submit();}}>Verify &amp; Recommend</Button>}<details><summary>Exceptions and retry</summary>{['SUBMITTED','UNDER_SCRUTINY','MANUAL_REVIEW','REGISTERED'].includes(c.status)&&<Button onClick={()=>post('return-defects',{reason:why})}>Return defects</Button>}{['REGISTERED','AUTHORITY_REVIEW','MANUAL_REVIEW'].includes(c.status)&&c.registry_verified&&<Button kind="btn-gold" onClick={()=>post('recommend')}>Retry recommendation</Button>}<Button onClick={()=>post('manual-review',{reason:why})}>Refer for manual review</Button></details></div>
 {recommendation&&<RecommendationDetails run={recommendation}/>}
 </div>;
}
export function RegistryPage(){
 const {catalog,error:catalogError}=useCatalog();const [cases,setCases]=useState([]);const [selected,setSelected]=useState(null);const [tab,setTab]=useState('Submitted');const [error,setError]=useState('');const [busy,setBusy]=useState(false);const [loading,setLoading]=useState(true);
 const load=useCallback(async()=>{const r=await api.get('/registry/queue');setCases(r.data.data);setSelected(p=>p?r.data.data.find(c=>c._id===p._id):null);},[]);
 useEffect(()=>{load().catch(e=>setError(message(e))).finally(()=>setLoading(false));},[load]);
 const groups={Submitted:['SUBMITTED','UNDER_SCRUTINY','Filed to Court'],Defects:['DEFECTS_RETURNED','Court Rejected'],Registered:['REGISTERED'],Recommendations:['AUTHORITY_REVIEW','RECOMMENDATION_PENDING'],'Manual Review':['MANUAL_REVIEW']};
 async function run(fn){setBusy(true);setError('');try{await fn();}catch(e){setError(message(e));}finally{setBusy(false);}}
 return <div className="gap-y"><ErrorBox error={error||catalogError}/><div className="f1-actions" role="tablist" aria-label="Registry queues">{Object.keys(groups).map(t=><button role="tab" aria-selected={tab===t} className={'btn '+(tab===t?'btn-gold':'btn-outline')} key={t} onClick={()=>setTab(t)}>{t} ({cases.filter(c=>groups[t].includes(c.status)).length})</button>)}</div><div className="f1-columns"><Panel title="Court Registry / Scrutiny">{loading?<Spinner/>:<div className="gap-y">{!cases.filter(c=>groups[tab].includes(c.status)).length&&<p>No filings in this queue.</p>}{cases.filter(c=>groups[tab].includes(c.status)).map(c=><Button key={c._id} onClick={()=>setSelected(c)}>{c.title} · {c.status}</Button>)}</div>}</Panel>{selected&&catalog&&<Panel title={selected.title}><fieldset className="f1-fieldset" disabled={busy}><ReviewEditor key={selected._id+selected.status} c={selected} catalog={catalog} run={run} refresh={load}/></fieldset>{busy&&<p role="status">Saving review…</p>}</Panel>}</div></div>;
}
function RecommendationDetails({run,selected,onSelect}){
 const r=run.result||{};const top=r.recommendations?.find(j=>!j.reason_codes?.includes('CAPACITY_REVIEW_REQUIRED'));return <section className="gap-y"><h3>{top ? 'Recommended judge: '+top.judge_id : 'Judge recommendation'}</h3>
 {top && (r.mode==='FIXED' ? <p>The verified court roster designates this judge.</p> : <p>
 Suitability score <strong>{top.score}</strong>. This judge has {top.pending_cases} pending cases,
 { ' '+top.workload_hours} workload hours and {top.capacity_hours-top.booked_hearing_hours} available calendar hours.
 The ranking compares capacity, availability and workload balance within this court.
 </p>)}<p>{r.reason==='NO_CLEARED_ELIGIBLE_JUDGE'?'Conflict review required before a judge can be recommended.':r.reason||'Human approval required'} · Method: {r.mode||'Manual review'}</p><p>{r.rule_version} · {r.model_version} · Eligible {r.eligible_count??0}, excluded {r.ineligible_count??0}</p>{r.rule_evidence&&<details><summary>Verified rule evidence</summary><dl>{Object.entries(r.rule_evidence).map(([k,v])=><React.Fragment key={k}><dt>{k.replaceAll('_',' ')}</dt><dd>{String(v)}</dd></React.Fragment>)}</dl></details>}{r.tie&&<div className="f1-error">Tied top scores: an explicit human choice and reason are required.</div>}{['STALE','SUPERSEDED','RETURNED'].includes(run.status)&&<div className="f1-error">This result cannot be approved. Registry must generate a fresh recommendation.</div>}
 {r.complexity&&<details><summary>Complexity: {r.complexity.complexity} · {r.complexity.prototype_hours} assumed hours</summary><ul>{r.complexity.decision_path.map((d,i)=><li key={i}>{d.feature} ({d.value}) {d.operator} {d.threshold}</li>)}</ul></details>}
 {onSelect && <Field label="Judge for allocation"><select value={selected} onChange={e=>onSelect(e.target.value)} disabled={run.status!=='READY'}>
 <option value="">Select eligible judge</option>{(r.recommendations||[]).map(j=><option key={j.judge_id} disabled={j.reason_codes?.includes('CAPACITY_REVIEW_REQUIRED')} value={j.judge_id}>{j.judge_id}{j.judge_id===top?.judge_id?' · recommended':''}</option>)}</select></Field>}
 <details><summary>Candidate comparison and calculations</summary> <div className="f1-table"><table className="data-table"><thead><tr><th>Judge</th>{r.mode==='RANK'&&<><th>Score</th><th>C / A / B</th><th>Pending</th><th>Work / capacity / booked hours</th><th>Variance before → after</th></>}</tr></thead><tbody>{(r.recommendations||[]).map(j=><tr key={j.judge_id}><td>{j.judge_id}{r.mode==='FIXED'?' · designated roster':''}{j.reason_codes?.includes('CAPACITY_REVIEW_REQUIRED')?' · manual capacity review required':''}</td>{r.mode==='RANK'&&<><td>{j.score}</td><td>{[j.capacity_score,j.availability_score,j.balance_score].map(v=>v.toFixed(3)).join(' / ')}</td><td>{j.pending_cases}</td><td>{j.workload_hours} / {j.capacity_hours} / {j.booked_hearing_hours}</td><td>{j.variance_before.toFixed(6)} → {j.variance_after.toFixed(6)}</td></>}</tr>)}</tbody></table></div>
 {r.mode==='RANK'&&<p>Score = 0.50 capacity + 0.30 availability + 0.20 relative balance. Capacity and availability are correlated. Balance is relative, not proof of improvement; scores are not probabilities.</p>}
</details>
 {!!r.exclusions?.length&&<details><summary>Restricted exclusion reasons</summary><ul>{r.exclusions.map(x=><li key={x.judge_id}>{x.judge_id}: {x.reason_codes.join(', ')}</li>)}</ul></details>}
 </section>;
}
export function AuthorityPage(){
 const {catalog}=useCatalog();
 const [cases,setCases]=useState([]);const [detail,setDetail]=useState(null);const [error,setError]=useState('');const [busy,setBusy]=useState(false);const [loading,setLoading]=useState(true);const [chosen,setChosen]=useState('');const [reason,setReason]=useState('');const [clearJudge,setClearJudge]=useState('');const [clearStatus,setClearStatus]=useState('UNKNOWN');
 const load=useCallback(async()=>{const r=await api.get('/authority/allocations/pending');setCases(r.data.data);},[]);
 useEffect(()=>{load().catch(e=>setError(message(e))).finally(()=>setLoading(false));},[load]);
 const select=async id=>{const r=await api.get(`/authority/cases/${id}/recommendations`);setDetail(r.data.data);setChosen('');setReason('');setClearJudge('');setClearStatus('UNKNOWN');};
 async function run(fn){setBusy(true);setError('');try{await fn();}catch(e){setError(message(e));}finally{setBusy(false);}}
 function fillAuthoritySample() {
  setError('');
  if (latest?.status === 'READY' && !clearJudge) {
   const candidate = latest.result?.recommendations?.find(j => (!chosen || j.judge_id===chosen) && !j.reason_codes?.includes('CAPACITY_REVIEW_REQUIRED'));
   if (!candidate) { setError('No recommended judge is available for approval.'); return; }
   setChosen(candidate.judge_id);
   setReason(reason || 'Selected ' + candidate.judge_id + ' after reviewing the current recommendation and roster.');
   return;
  }
  // Prefer within-capacity roster candidates when suggesting a conflict review.
  // Final allocation always uses the live recommendation, including capacity checks.
  const rank = id => { const i = AUTHORITY_PREFERRED_JUDGES.indexOf(id); return i === -1 ? AUTHORITY_PREFERRED_JUDGES.length : i; };
  const reviewOrder=[...detail.judges].sort((a,b)=>rank(a.judge_id)-rank(b.judge_id));
  const candidate = reviewOrder.find(j => j.active !== false &&
   (!clearJudge || j.judge_id === clearJudge) &&
   !detail.clearances.some(entry => entry.judge_id === j.judge_id && entry.status !== 'UNKNOWN'));
  if (!candidate) { setError('No unreviewed candidate available. Generate a fresh recommendation in Registry after clearance review.'); return; }
  setChosen('');
  setClearJudge(candidate.judge_id);
  setClearStatus(clearStatus==='UNKNOWN'?'CLEAR':clearStatus);
  setReason(reason || (clearStatus==='BLOCK'?'Conflict identified for ':'No conflict identified for ') + candidate.judge_id + ' after review of the filing.');
 }
 async function clearAllSample() {
  const pending = (detail?.judges || []).filter(j => j.active !== false &&
   !detail.clearances.some(entry => entry.judge_id === j.judge_id && entry.status !== 'UNKNOWN'));
  if (!pending.length) { setError('All active judges in this court already have a conflict decision.'); return; }
  let version = c.version;
  for (let i = 0; i < pending.length; i++) {
   const j = pending[i];
   const r = await api.put(`/authority/cases/${c._id}/clearances/${j.judge_id}`, {
    status: 'CLEAR',
    reason: `No conflict identified for ${j.judge_id} after review of the filing.`,
    caseVersion: version,
    recommendNow: i === pending.length - 1,
   });
   version = r.data?.data?.version ?? version + 1;
  }
  await select(c._id);
  await load();
 }
 const c=detail?.case;const latest=detail?.recommendations[0];
 const unreviewedCount=(detail?.judges||[]).filter(j=>j.active!==false&&!detail.clearances.some(entry=>entry.judge_id===j.judge_id&&entry.status!=='UNKNOWN')).length;
 return <div className="gap-y"><ErrorBox error={error}/><div className="f1-columns"><Panel title="Competent Judicial Authority"><p>Only explicitly authorized courts are shown. Registry and authority use separate accounts.</p>{loading?<Spinner/>:!cases.length?<p>{error ? null : 'No registered cases awaiting review.'}</p>:<div className="gap-y">{cases.map(x=><Button key={x._id} onClick={()=>run(()=>select(x._id))}>{x.title} · {x.status}</Button>)}</div>}</Panel>{detail&&<Panel title={c.case_number}><fieldset className="f1-fieldset" disabled={busy}><p>{c.title} · {c.category} / {c.subcategory} · {c.proceeding}</p><p>{c.court_id} · Case version {c.version}</p><History c={c}/><details key={latest?.recommendation_id||c._id} open={latest?.status!=='READY'}><summary>Individual conflict review</summary><p>Review each candidate individually. Missing clearance is UNKNOWN. Known blocks cannot be overridden.</p><Field label="Candidate judge"><select value={clearJudge} onChange={e=>{setClearJudge(e.target.value);setChosen('');setReason('');setClearStatus('UNKNOWN');}}><option value="">Select candidate for review</option>{detail.judges.map(j=><option key={j.judge_id} value={j.judge_id}>{j.judge_id} · {detail.clearances.find(x=>x.judge_id===j.judge_id)?.status||'UNKNOWN'}</option>)}</select></Field><Field label="Clearance decision"><select value={clearStatus} onChange={e=>{setClearStatus(e.target.value);setChosen('');setReason('');}}><option>UNKNOWN</option><option>CLEAR</option><option>BLOCK</option></select></Field></details><div className="f1-actions">{catalog?.sample_enabled&&<Button onClick={fillAuthoritySample}>Use Sample Data</Button>}{catalog?.sample_enabled&&unreviewedCount>1&&<Button onClick={()=>run(clearAllSample)}>Clear all unreviewed ({unreviewedCount}) for score ranking</Button>}</div><Input label="Reason (required for clearance, return, tied or non-top choice)" value={reason} onChange={setReason}/>{clearJudge&&<Button disabled={!reason.trim()} onClick={()=>run(async()=>{await api.put(`/authority/cases/${c._id}/clearances/${clearJudge}`,{status:clearStatus,reason,caseVersion:c.version,recommendNow:true});await select(c._id);await load();})}>Save conflict review and refresh recommendation</Button>}
 {latest?<RecommendationDetails run={latest} selected={chosen} onSelect={id=>{setChosen(id);setReason('');setClearJudge('');}}/>:<p>No recommendation yet. Save a conflict review to generate a recommendation.</p>}
 <div className="f1-actions"><Button kind="btn-gold" disabled={!chosen||latest?.status!=='READY'} onClick={()=>run(async()=>{if(!window.confirm(`Approve allocation to ${chosen}?`))return;await api.post(`/authority/cases/${c._id}/approve`,{recommendationId:latest.recommendation_id,judgeId:chosen,caseVersion:c.version,reason,idempotencyKey:crypto.randomUUID()});setDetail(null);await load();})}>Approve Allocation</Button><Button disabled={!reason.trim()} onClick={()=>run(async()=>{await api.post(`/authority/cases/${c._id}/return`,{reason,caseVersion:c.version});await select(c._id);await load();})}>Return / refer exception</Button></div><details><summary>Restricted audit trail</summary><ol>{detail.audit.map(a=><li key={a._id}>{new Date(a.timestamp).toLocaleString()} · {a.actor_role} · {a.action}: {a.reason}</li>)}</ol></details></fieldset>{busy&&<p role="status">Checking current eligibility and saving…</p>}</Panel>}</div></div>;
}
