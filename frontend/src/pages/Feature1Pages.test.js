import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Simulate } from 'react-dom/test-utils';
import { MemoryRouter } from 'react-router-dom';
import { FilingPage, AuthorityPage, RegistryPage } from './Feature1Pages';
import api from '../utils/api';
jest.mock('../utils/api',()=>({get:jest.fn(),post:jest.fn(),put:jest.fn()}));
jest.mock('../context/AuthContext',()=>({useAuth:()=>({user:{role:'citizen'}})}));
let container,root;
beforeEach(()=>{global.IS_REACT_ACT_ENVIRONMENT=true;container=document.createElement('div');document.body.appendChild(container);root=createRoot(container);jest.clearAllMocks();});
afterEach(async()=>{await act(async()=>root.unmount());container.remove();});
const mount=async node=>act(async()=>{root.render(<MemoryRouter future={{v7_startTransition:true,v7_relativeSplatPath:true}}>{node}</MemoryRouter>);});
const button=text=>[...container.querySelectorAll('button')].find(b=>b.textContent.includes(text));
test('direct submission starts unverified with unknown complexity and no judge selection',async()=>{
 api.get.mockImplementation(url=>Promise.resolve({data:{data:url==='/lawyers'?[]:{courts:[{court_id:'SIM-CIVIL_TRIAL',allocation_mode:'RANK'}],categories:[{category_id:'C1',category:'CIVIL',subcategory:'property dispute',proceeding:'ORIGINAL'}]}}}));
 api.post.mockResolvedValue({data:{data:{filing_reference:'NEW-DYNAMIC'}}});
 await mount(<FilingPage/>);
 expect(container.textContent).toContain('Create filing');expect(container.textContent).toContain('Direct filing');
 const fields=[...container.querySelectorAll('label')];const control=label=>fields.find(l=>l.textContent.startsWith(label)).querySelector('input,textarea,select');
 await act(async()=>{Simulate.change(control('Case title'),{target:{value:'Synthetic UI filing'}});Simulate.change(control('Case summary'),{target:{value:'A fictional property dispute'}});Simulate.change(control('Requested court'),{target:{value:'SIM-CIVIL_TRIAL'}});});
 await act(async()=>Simulate.submit(container.querySelector('form')));
 expect(api.post).toHaveBeenCalledTimes(1);const [url,body]=api.post.mock.calls[0];expect(url).toBe('/cases');expect(body.submitNow).toBe(true);expect(body.title).toBe('Synthetic UI filing');expect(body).not.toHaveProperty('judge_id');expect(body).not.toHaveProperty('registry_verified');expect(body).not.toHaveProperty('complexity_inputs');expect(container.textContent).toContain('NEW-DYNAMIC');
});
test('authority fixed roster has no ranking score and cannot approve without explicit selection',async()=>{
 const c={_id:'case1',title:'Synthetic fixed filing',case_number:'DEMO/1',version:2,status:'AUTHORITY_REVIEW',court_id:'SIM-MAG-EG-II',status_history:[]};
 api.get.mockImplementation(url=>Promise.resolve({data:{data:url.endsWith('/pending')?[c]:{case:c,judges:[{judge_id:'DEMO-J007'}],clearances:[],audit:[],recommendations:[{status:'READY',recommendation_id:'r1',result:{mode:'FIXED',recommendations:[{judge_id:'DEMO-J007',score:null}],exclusions:[]}}]}}}));
 await mount(<AuthorityPage/>);await act(async()=>button('Synthetic fixed filing').click());
 expect(container.textContent).toContain('designated roster');expect(container.textContent).not.toContain('Variance before');expect(button('Approve Allocation').disabled).toBe(true);
 await act(async()=>Simulate.change([...container.querySelectorAll('select')].at(-1),{target:{value:'DEMO-J007'}}));expect(button('Approve Allocation').disabled).toBe(false);expect(api.post).not.toHaveBeenCalled();
});
test('API errors have an accessible visible state',async()=>{api.get.mockRejectedValue({response:{data:{message:'Court permission required'}}});await mount(<AuthorityPage/>);expect(container.querySelector('[role=alert]').textContent).toBe('Court permission required');});
const demoCatalog={sample_enabled:true,courts:[{court_id:'SIM-CIVIL_TRIAL',allocation_mode:'RANK'}],categories:[{category_id:'1',category:'CIVIL',subcategory:'property dispute',proceeding:'ORIGINAL'}]};
test('citizen sample preserves entered title and prepares attachment without submission',async()=>{
 api.get.mockImplementation(url=>Promise.resolve({data:{data:url==='/lawyers'?[]:demoCatalog}}));
 await mount(<FilingPage/>);
 const title=container.querySelector('input');
 await act(async()=>Simulate.change(title,{target:{value:'My property filing'}}));
 await act(async()=>button('Use Sample Data').click());
 expect(title.value).toBe('My property filing');expect(container.textContent).toContain('Property exhibit index.txt');
 expect(api.post).not.toHaveBeenCalled();expect(button('Submit Case')).toBeTruthy();
});
for(const status of ['SUBMITTED','UNDER_SCRUTINY']){
 test('registry sample prepares '+status+' without saving',async()=>{
 const filing={_id:'x',title:'Boundary dispute',description:'Adjacent residential plots',status,requested_court_id:'SIM-CIVIL_TRIAL',category:'CIVIL',subcategory:'property dispute',proceeding:'ORIGINAL'};
 api.get.mockImplementation(url=>Promise.resolve({data:{data:url.includes('catalog')?demoCatalog:[filing]}}));
 await mount(<RegistryPage/>);await act(async()=>button('Boundary dispute').click());
 await act(async()=>button('Use Sample Data').click());
 const checks=[...container.querySelectorAll('input[type=checkbox]')];
 expect(checks.length).toBe(status==='SUBMITTED'?3:6);expect(checks.every(c=>c.checked)).toBe(true);
 if(status==='UNDER_SCRUTINY')expect([...container.querySelectorAll('input[type=number]')].every(i=>i.value!=='')).toBe(true);
 expect(api.post).not.toHaveBeenCalled();
 });
}
test.each([false,true])('authority sample stages a choice without writing, ready=%s',async ready=>{
 const c={_id:'sample',title:'Property filing',case_number:'Test/123',status:ready?'AUTHORITY_REVIEW':'MANUAL_REVIEW'};
 const detail={case:c,judges:[{judge_id:'DEMO-J003',active:true}],clearances:[],audit:[],recommendations:ready?[{status:'READY',result:{mode:'FIXED',recommendations:[{judge_id:'DEMO-J003',score:null}]}}]:[]};
 api.get.mockImplementation(url=>Promise.resolve({data:{data:url.includes('catalog')?demoCatalog:url.endsWith('/pending')?[c]:detail}}));
 await mount(<AuthorityPage/>);await act(async()=>button('Property filing').click());
 await act(async()=>button('Use Sample Data').click());
 const controls=[...container.querySelectorAll('select')];
 expect(controls[ready?controls.length-1:0].value).toBe('DEMO-J003');
 if(!ready)expect(controls[1].value).toBe('CLEAR');
 expect(container.querySelector('input').value).toBeTruthy();
 expect(api.put).not.toHaveBeenCalled();expect(api.post).not.toHaveBeenCalled();
});
const fullDemoCatalog={
 sample_enabled:true,
 courts:[
  {court_id:'SIM-CIVIL_TRIAL',allocation_mode:'RANK'},
  {court_id:'SIM-MAG-EG-II',allocation_mode:'FIXED'},
  {court_id:'SIM-SESSIONS_TRIAL',allocation_mode:'RANK'},
  {court_id:'SIM-FAMILY_TRIAL',allocation_mode:'RANK'}
 ],
 categories:[
  {category_id:'1',category:'CIVIL',subcategory:'property dispute',proceeding:'ORIGINAL'},
  {category_id:'2',category:'CRIMINAL',subcategory:'theft',proceeding:'ORIGINAL'},
  {category_id:'3',category:'SESSIONS',subcategory:'robbery',proceeding:'ORIGINAL'},
  {category_id:'4',category:'FAMILY',subcategory:'maintenance',proceeding:'ORIGINAL'}
 ]
};
test('citizen sample supports sessions preset and prepares complexity inputs',async()=>{
 api.get.mockImplementation(url=>Promise.resolve({data:{data:url==='/lawyers'?[]:fullDemoCatalog}}));
 await mount(<FilingPage/>);
 const scenario=container.querySelector('select[aria-label="Sample scenario"]');
 await act(async()=>Simulate.change(scenario,{target:{value:'SIM-SESSIONS_TRIAL'}}));
 await act(async()=>button('Use Sample Data').click());
 expect(container.querySelector('input').value).toContain('State v. M. Karthik');
 expect(container.textContent).toContain('Complexity inputs prepared (8/8 fields)');
 expect(api.post).not.toHaveBeenCalled();
});
test('registry sample fills sessions committal fields and all scrutiny checks',async()=>{
 const filing={_id:'s1',title:'Highway robbery',description:'Sessions committal filing',status:'UNDER_SCRUTINY',requested_court_id:'SIM-SESSIONS_TRIAL',category:'SESSIONS',subcategory:'robbery',proceeding:'ORIGINAL'};
 api.get.mockImplementation(url=>Promise.resolve({data:{data:url.includes('catalog')?fullDemoCatalog:[filing]}}));
 await mount(<RegistryPage/>);await act(async()=>button('Highway robbery').click());
 await act(async()=>button('Use Sample Data').click());
 const checks=[...container.querySelectorAll('input[type=checkbox]')];
 expect(checks.length).toBe(7);
 expect(checks.every(c=>c.checked)).toBe(true);
 expect(container.textContent).not.toContain('No filings');
 expect([...container.querySelectorAll('input[type=number]')].slice(-8).every(i=>i.value!=='')).toBe(true);
 const committalInput=[...container.querySelectorAll('label')].find(l=>l.textContent.includes('Committal order reference')).querySelector('input');
 expect(committalInput.value).toBe('COMM-CHN-2026-041');
 expect(api.post).not.toHaveBeenCalled();
});
test('authority sample prioritizes within-capacity judge DEMO-J015 for sessions court',async()=>{
 const c={_id:'s1',title:'Highway robbery',case_number:'DEMO/CHN/2026/1',status:'MANUAL_REVIEW',court_id:'SIM-SESSIONS_TRIAL'};
 const detail={case:c,judges:[{judge_id:'DEMO-J010',active:true},{judge_id:'DEMO-J015',active:true}],clearances:[],audit:[],recommendations:[]};
 api.get.mockImplementation(url=>Promise.resolve({data:{data:url.includes('catalog')?fullDemoCatalog:url.endsWith('/pending')?[c]:detail}}));
 await mount(<AuthorityPage/>);await act(async()=>button('Highway robbery').click());
 await act(async()=>button('Use Sample Data').click());
 expect(container.querySelector('select').value).toBe('DEMO-J015');
 expect(api.put).not.toHaveBeenCalled();
});
test('authority clear all unreviewed clears each active judge sequentially for score ranking',async()=>{
 const c={_id:'c1',title:'Boundary dispute',case_number:'DEMO/CHN/2026/2',status:'MANUAL_REVIEW',court_id:'SIM-CIVIL_TRIAL',version:3};
 const detail={case:c,judges:[{judge_id:'DEMO-J003',active:true},{judge_id:'DEMO-J006',active:true}],clearances:[],audit:[],recommendations:[]};
 api.get.mockImplementation(url=>Promise.resolve({data:{data:url.includes('catalog')?fullDemoCatalog:url.endsWith('/pending')?[c]:detail}}));
 api.put.mockResolvedValueOnce({data:{data:{version:4}}}).mockResolvedValueOnce({data:{data:{version:5}}});
 await mount(<AuthorityPage/>);await act(async()=>button('Boundary dispute').click());
 await act(async()=>button('Clear all unreviewed (2) for score ranking').click());
 expect(api.put).toHaveBeenCalledTimes(2);
 expect(api.put.mock.calls[0][0]).toBe('/authority/cases/c1/clearances/DEMO-J003');
 expect(api.put.mock.calls[0][1]).toMatchObject({status:'CLEAR',caseVersion:3,recommendNow:false});
 expect(api.put.mock.calls[1][0]).toBe('/authority/cases/c1/clearances/DEMO-J006');
 expect(api.put.mock.calls[1][1]).toMatchObject({status:'CLEAR',caseVersion:4,recommendNow:true});
});
