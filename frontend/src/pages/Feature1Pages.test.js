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
