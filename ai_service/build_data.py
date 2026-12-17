from pathlib import Path
import csv,json,random,datetime
P=Path(__file__).parent; D=P/'data'; D.mkdir(exist_ok=True); (D/'reference').mkdir(exist_ok=True); (D/'demo').mkdir(exist_ok=True)
r=random.Random(42)
JURL='https://chennai.dcourts.gov.in/list-of-judges/'
CURL='https://chennai.dcourts.gov.in/contact-us/'
PDF='https://cdnbbsr.s3waas.gov.in/s3ec029bd5ee6fe55aaeb673025dbcb8f9/uploads/2024/11/2024111571.pdf'
NCRB='https://www.ncrb.mha.gov.in/uploads/SankalanPortal/ChaptersBNSS.html'
def write(name,rows):
 p=D/name; p.parent.mkdir(exist_ok=True,parents=True)
 with p.open('w',newline='',encoding='utf-8') as f:
  w=csv.DictWriter(f,fieldnames=list(rows[0]));w.writeheader();w.writerows(rows)
 return rows
# Public posting snapshot: selected core and special establishments; one row per post, not person.
raw='''M.N.Senthil Kumar|Principal Judge|CITY|Chennai
R.Sathya|I Additional Judge|CITY|Chennai
R.Sathya|II Additional Judge (FAC)|CITY|Chennai
R.K.P.Tamilarasi|III Additional Judge (FAC)|CITY|Chennai
R.K.P.Tamilarasi|IV Additional Judge|CITY|Chennai
R.Sathya|V Additional Judge (TADA, FAC)|CITY|Chennai
G.Sriramajeyam|VI Additional Judge (FAC)|CITY|Chennai
G.Sriramajeyam|VII Additional Judge|CITY|Chennai
E.Bakthavachalu|X Additional Judge (corruption, FAC)|CORRUPTION|Singaravelar Maaligai
D.Sivakumar|XV Additional Judge (FTC I)|CITY|Singaravelar Maaligai
A.S.Hariharakumar|XVI Additional Judge (FTC II)|CITY|Singaravelar Maaligai
E.Bakthavachalu|XVII Additional Judge (FTC III)|CITY|Singaravelar Maaligai
C.Sanjai Baba|XVIII Additional Judge (FTC IV, FAC)|CITY|Singaravelar Maaligai
C.Sanjai Baba|XIX Additional Judge (FTC V, FAC)|CITY|Singaravelar Maaligai
A.Prabavathi|XX Additional Judge (FAC)|CITY|Allikulam
A.Prabavathi|XXI Additional Judge|CITY|Allikulam
S.Ramya|XXII Additional Judge|CITY|Allikulam
N.Logeswaran|Special Sessions Court I (MP/MLA)|MP_MLA|Singaravelar Maaligai
D.Sivakumar|Special Sessions Court II (MP/MLA)|MP_MLA|Singaravelar Maaligai
V.Jagannathan|Additional Special Court (MP/MLA, FAC)|MP_MLA|Singaravelar Maaligai
C.Sanjai Baba|Principal Family Judge|FAMILY|Chennai
M.Murthy|I Additional Principal Judge (FAC)|FAMILY|Chennai
E.Sasikala|II Additional Principal Judge|FAMILY|Chennai
M.Murthy|III Additional Principal Judge|FAMILY|Chennai
S.T.Lakshmi Ramesh|IV Additional Principal Judge (FAC)|FAMILY|Chennai
P.Nagarajan|V Additional Principal Judge|FAMILY|Chennai
S.T.Lakshmi Ramesh|VI Additional Principal Judge|FAMILY|Chennai
G.Vijayakumar|VII Additional Principal Judge|FAMILY|Chennai
T Malarvalantina|Principal Special Judge|EC_NDPS|Chennai
S.Govindharajan|I Additional Special Judge|EC_NDPS|Chennai
K.Arunachalam|II Additional Special Judge|EC_NDPS|Chennai
K.Kayathri|Principal Labour Court Presiding Officer|LABOUR|Chennai
K.Kayathri|I Additional Labour Court (FAC)|LABOUR|Chennai
P.R.Supraja|II Additional Labour Court (FAC)|LABOUR|Chennai
P.R.Supraja|III Additional Labour Court|LABOUR|Chennai
J.A.Kokila|VIII Additional Judge|CBI|Chennai
S.Isvarane|IX Additional Judge|CBI|Chennai
A.S.Ravi|XI Additional Judge|CBI|Singaravelar Maaligai
K.Kayathri|XII Additional Judge|CBI|Chennai
J.Omprakash|XIII Additional Judge (FAC)|CBI|Chennai
J.Omprakash|XIV Additional Judge (FAC)|CBI|Chennai
J.Omprakash|XXIV Additional Judge (bank and financial institution cases)|CBI|Allikulam
P.Mathusuthanan|Chief Judge|SMALL_CAUSES|Chennai
A.B.Naseer Ali|II Judge|SMALL_CAUSES|Chennai
M.Dharmaprabu|III Judge|SMALL_CAUSES|Chennai
M.Arundhadhi|IV Judge|SMALL_CAUSES|Chennai
M.Shakkira Banu|V Judge|SMALL_CAUSES|Chennai
K.S. Rajesh Kumar|VI Judge|SMALL_CAUSES|Chennai
V.Geetha|VII Judge (FAC)|SMALL_CAUSES|Chennai
V.Geetha|VIII Judge|SMALL_CAUSES|Chennai
V.Geetha|IX Judge (FAC)|SMALL_CAUSES|Chennai
R.D.Aarthi|X Judge (FAC)|SMALL_CAUSES|Chennai
R.D.Aarthi|XI Judge|SMALL_CAUSES|Chennai
P.Nithya|XII Judge|SMALL_CAUSES|Chennai
N.Eniya|XIII Judge (FAC)|SMALL_CAUSES|Chennai
N.Eniya|XIV Judge|SMALL_CAUSES|Chennai
R.Yugesh|XV Judge|SMALL_CAUSES|Chennai
N.Kaviyadharsini|XVI Judge|SMALL_CAUSES|Chennai
S.Vadivel|Special Sub Judge I (MCOP)|MCOP|Chennai
K.Ramesh|Special Sub Judge II (MCOP)|MCOP|Chennai
S.Padma|District Judge, POCSO special court|POCSO|Chennai
K.H.Elavazhagan|Presiding Officer|INDUSTRIAL|Chennai
G.Radhakrishnan|Special Judge|TNPID|Chennai
L.S.Sathiyamurthy|Special Judge|CORRUPTION|Chennai
G.Prabagaran|Sessions Judge|MAHILA|Allikulam
S.Ganapathisamy|Principal Judge|COMMERCIAL|Egmore
S.Ganapathisamy|Additional District Judge (FAC)|COMMERCIAL|Egmore
D.V.Aanand|Additional CJM E.O. I|ECONOMIC|Egmore
P.Vidhya|Additional CJM E.O. II|ECONOMIC|Egmore
R.Girija Rani|Chief Metropolitan/Judicial Magistrate|MAGISTRATE|Egmore
M.Sivasakthi|Additional Chief Metropolitan/Judicial Magistrate|MAGISTRATE|Egmore
S.Indulatha|II Metropolitan/Judicial Magistrate|MAGISTRATE|Egmore
T.Rajesh Raju|V Metropolitan/Judicial Magistrate|MAGISTRATE|Egmore
F.Rehana Begum|VI Metropolitan/Judicial Magistrate|MAGISTRATE|Egmore
M.S.Varalakshmi|X Metropolitan/Judicial Magistrate|MAGISTRATE|Egmore
L.Shakila|XII Metropolitan/Judicial Magistrate|JJB|Kellys
S.Mumtaj|XIII Metropolitan/Judicial Magistrate|MAGISTRATE|Egmore
V.A.Tamilarasi|XIV Metropolitan/Judicial Magistrate|MAGISTRATE|Egmore
P.Mahalakshmi|XIX Metropolitan/Judicial Magistrate|MAGISTRATE|Allikulam
T.Mugizhambigai|XX Metropolitan/Judicial Magistrate|MAGISTRATE|Allikulam
G.Ramasankaran|XXI Metropolitan/Judicial Magistrate|MAGISTRATE|Egmore
P.Mahalakshmi|XXII Magistrate (virtual, FAC)|MAGISTRATE|Egmore
P.Mahalakshmi|XXIV Magistrate (mobile, FAC)|MAGISTRATE|Egmore
M.Kalimuthuvel|XXV Metropolitan/Judicial Magistrate|MAGISTRATE|Egmore
N.Thilageswari|XXVI Metropolitan/Judicial Magistrate|MAGISTRATE|Egmore
V.Muralitharan|XXVIII Magistrate (CCB/CBCID)|CCB|Egmore
S.Subramani|Additional Magistrate (CCB)|CCB|Allikulam
D.Pavithra|XXXII Magistrate (Railway Act)|RAILWAY|Egmore
A.Vanathi|XXXIII Magistrate (Mahila)|MAHILA|Egmore
C.Sundarapandian|VII Metropolitan/Judicial Magistrate (FAC)|MAGISTRATE|George Town
C.Sundarapandian|III Metropolitan/Judicial Magistrate|MAGISTRATE|George Town
V.Vannamalar|VIII Metropolitan/Judicial Magistrate|MAGISTRATE|George Town
K.Bakkiaraj|XV Metropolitan/Judicial Magistrate|MAGISTRATE|George Town
G.Gengaraj|XVI Metropolitan/Judicial Magistrate|MAGISTRATE|George Town
R.Suganthi|XXXVII Magistrate (FTC IV)|MAGISTRATE|George Town
N.Alicia|IV Metropolitan/Judicial Magistrate|MAGISTRATE|Saidapet
S.P.Kavitha|IX Metropolitan/Judicial Magistrate|MAGISTRATE|Saidapet
P.Kavitha|XI Metropolitan/Judicial Magistrate|MAGISTRATE|Saidapet
K.Ram Kumar|XVII Metropolitan/Judicial Magistrate|MAGISTRATE|Saidapet
R.Senthil Kumar|XVIII Metropolitan/Judicial Magistrate|MAGISTRATE|Saidapet
K.R.Padma Kumari|XXIII Metropolitan/Judicial Magistrate|MAGISTRATE|Saidapet
B.Vaishnavi|XXXVI Magistrate (FTC III)|MAGISTRATE|Saidapet
S.Prince Samuvel Raj|XXVII Metropolitan/Judicial Magistrate|MAGISTRATE|Saidapet
A.K.N.Chandra Praba|XXXVIII Magistrate (NI Act FTC)|NI_ACT|Saidapet'''
people={}; posts=[]
for i,line in enumerate(raw.splitlines(),1):
 n,des,group,loc=line.split('|'); pid=people.setdefault(n,f'PUB-{len(people)+1:03}')
 posts.append(dict(post_id=f'POST-{i:03}',public_person_key=pid,public_name=n,designation_normalized=des,court_group=group,location=loc,additional_charge='FAC' in des,source_url=JURL,source_page_updated='2026-12-07',status='PUBLIC_POSTING_NOT_ROSTER',allocatable=False))
write('reference/public_judge_postings.csv',posts)
groups={}
for x in posts:groups.setdefault((x['court_group'],x['location']),0);groups[(x['court_group'],x['location'])]+=1
write('reference/public_court_groups.csv',[dict(court_group=g,location=l,listed_post_count=n,source_url=JURL,status='REFERENCE_ONLY') for (g,l),n in groups.items()])
# Normalized station subset from the published 2024 table, printed PDF pages (1-based).
station_groups=[('EGMORE','II','D-1:Triplicane,D-2:Anna Salai,D-3:Ice House,D-4:Zambazaar,D-5:Marina,D-6:Anna Square,G-1:Vepery,G-2:Periamet,G-3:Kilpauk,G-5:Secretariat Colony,G-7:Chetpet','4-5'),('EGMORE','V','K-1:Sembium,K-2:Ayanavaram,K-3:Aminjikarai,K-4:Anna Nagar,K-5:Peravallur,K-6:T.P.Chathiram,K-7:ICF,K-8:Arumbakkam,K-9:Thiru-vi-ka Nagar,K-10:Koyambedu,K-11:CMBT','6-7'),('EGMORE','X','P-1:Pulianthope,P-2:Otteri,P-3:Vyasarpadi,P-4:Basin Bridge,P-5:MKB Nagar,P-6:Kodungaiyur','10-11'),('EGMORE','XIII','V-1:Villivakkam,V-4:Rajamangalam,V-5:Thirumangalam,V-6:Kolathur','12-13'),('EGMORE','XIV','F-1:Chindadripet,F-2:Egmore,F-3:Nungambakkam,F-4:Thousand Lights','13-14'),('GEORGE_TOWN','VII','B-1:North Beach,B-2:Esplanade,B-3:Fort,B-4:High Court Campus','38'),('GEORGE_TOWN','VIII','C-1:Flower Bazaar,C-2:Elephant Gate,C-3:Seven Wells,C-4:Rajiv Gandhi Govt Hospital,C-5:Kothawal Chavadi','39-40'),('GEORGE_TOWN','XV','H-1:Old Washermenpet,H-3:Tondiarpet,H-4:Korukkupet,H-5:New Washermenpet,H-6:RK Nagar','40-41'),('GEORGE_TOWN','XVI','N-1:Royapuram,N-2:Kasimedu,N-3:Muthialpet,N-4:Fishing Harbour','41-42'),('SAIDAPET','IX','J-1:Saidapet,J-2:Adyar,J-3:Guindy,J-4:Kotturpuram,J-5:Shastri Nagar','45-46'),('SAIDAPET','XVII','R-1:Mambalam,R-2:Kodambakkam,R-3:Ashok Nagar,R-4:Soundarapandianar Angadi,F-5:Choolaimedu,R-8:Vadapalani','48-49'),('SAIDAPET','XVIII','E-1:Mylapore,E-2:Royapettah,E-3:Teynampet,J-6:Thiruvanmiyur,J-7:Velachery,J-13:Taramani','49'),('SAIDAPET','XXIII','E-4:Abiramipuram,E-5:Foreshore Estate,R-5:Virugambakkam,R-6:Kumaran Nagar,R-7:KK Nagar,R-10:MGR Nagar','50')]
stations=[]
for unit,number,items,pages in station_groups:
 for item in items.split(','):
  code,name=item.split(':');stations.append(dict(station_code=code,station_name=name,court_number=number,unit=unit,document_case_class='IPC cases (historical wording; not blanket BNS mapping)',pdf_pages=pages,source_year=2024,source_url=PDF,status='HISTORICAL_REVALIDATE',allocatable=False))
write('reference/police_station_jurisdiction_2024.csv',stations)
write('reference/legal_rule_register.csv',[dict(rule_id=i,topic=t,legal_reference=ref,source_url=u,implementation_note=note,status='REQUIRES_LEGAL_VALIDATION') for i,t,ref,u,note in [('L01','Magistrate make-over','BNSS 212',NCRB,'Competent magistrate and authorized make-over'),('L02','Sessions cognizance','BNSS 213',NCRB,'Check committal or statutory exception'),('L03','Additional Sessions trial','BNSS 214',NCRB,'Require general or special order'),('L04','Conviction appeal','BNSS 415',NCRB,'Determine specific appeal route and exceptions'),('L05','Sessions appeal assignment','BNSS 422',NCRB,'Check authorized appeal make-over'),('L06','Civil appeal','Chennai City Civil Court Act s15','https://www.casemine.com/act/in/5ed4fb59894ef23297d8c896','Check current amended law and appealability'),('L07','Civil jurisdiction','CPC and current local notifications','https://www.indiacode.nic.in/','Obtain territorial and pecuniary thresholds'),('L08','Family court jurisdiction','Family Courts Act ss7,8,19','https://www.indiacode.nic.in/','Validate jurisdiction and appeal exceptions')]])
# Synthetic taxonomy: official CIS codes left blank; categories are local application codes.
catdefs={ 'CIVIL':('CIVIL_TRIAL',['property dispute','money recovery','contract dispute','injunction','partition','specific performance']), 'CRIMINAL':('MAG_TRIAL',['theft','assault','cheating','forgery','criminal intimidation','mischief']), 'SESSIONS':('SESSIONS_TRIAL',['murder','robbery','attempt to murder','serious assault']), 'FAMILY':('FAMILY_TRIAL',['divorce','maintenance','child custody','restitution of conjugal rights','judicial separation']), 'CIVIL_APPEAL':('CIVIL_APPEAL',['civil decree appeal','civil order appeal']), 'CRIMINAL_APPEAL':('CRIMINAL_APPEAL',['magistrate conviction appeal','criminal sentence appeal']), 'COMMERCIAL':('REVIEW',['commercial contract','partnership dispute']), 'LABOUR':('REVIEW',['wage dispute','termination dispute']), 'MCOP':('REVIEW',['motor accident injury','motor accident death']), 'NDPS':('REVIEW',['drug offence']), 'POCSO':('REVIEW',['POCSO offence']), 'CBI':('REVIEW',['CBI assigned matter']), 'CORRUPTION':('REVIEW',['bribery']), 'ECONOMIC':('REVIEW',['economic offence']), 'CYBER':('REVIEW',['online fraud','identity theft']), 'NI_ACT':('REVIEW',['cheque dishonour']), 'JJB':('REVIEW',['juvenile matter']), 'TNPID':('REVIEW',['deposit fraud']) }
catrows=[]
for cat,(pool,subs) in catdefs.items():
 for sub in subs:catrows.append(dict(category_id=f'CAT-{len(catrows)+1:03}',category=cat,subcategory=sub,demo_pool=pool,proceeding='APPEAL' if cat.endswith('APPEAL') else 'ORIGINAL',official_cis_code='',status='PROPOSED_TAXONOMY'))
write('demo/case_categories.csv',catrows)
pools=['CIVIL_TRIAL','MAG_TRIAL','SESSIONS_TRIAL','FAMILY_TRIAL','CIVIL_APPEAL','CRIMINAL_APPEAL']
# 30 fictional judges; mag pool broken into separate court codes, no cross-court ranking.
judges=[]; roster=[]; courts=[]; rules=[]
for pool in pools:
 ids=['SIM-MAG-EG-II','SIM-MAG-GT-VII','SIM-MAG-SA-IX'] if pool=='MAG_TRIAL' else ['SIM-'+pool]
 for cid in ids:
  mode='FIXED' if pool=='MAG_TRIAL' else 'RANK'
  courts.append(dict(court_id=cid,court_pool=pool,district='CHENNAI',allocation_mode=mode,source='SYNTHETIC',rule_version='DEMO-1'))
  rules.append(dict(rule_id='R-'+cid,court_id=cid,court_pool=pool,district='CHENNAI',proceeding='APPEAL' if pool.endswith('APPEAL') else 'ORIGINAL',allocation_mode=mode,authority_review_required=True,source='SYNTHETIC',rule_version='DEMO-1'))
  count=1 if pool=='MAG_TRIAL' else (6 if pool in ['CIVIL_TRIAL','SESSIONS_TRIAL'] else 5)
  for _ in range(count):
   jid=f'DEMO-J{len(judges)+1:03}';judges.append(dict(judge_id=jid,display_name='Fictional Judge '+jid[-3:],court_id=cid,court_pool=pool,active=True,source='SYNTHETIC'))
   roster.append(dict(judge_id=jid,court_id=cid,court_pool=pool,allocation_mode=mode,effective_from='2026-12-01',effective_to='2027-01-31',rule_version='DEMO-1',source='SYNTHETIC'))
write('demo/courts.csv',courts);write('demo/jurisdiction_rules.csv',rules);write('demo/judges.csv',judges);write('demo/judicial_roster.csv',roster)
features=['parties','witnesses','documents','issues','charges','expert_evidence','related_cases','stage_code']
levels=['LOW','MEDIUM','HIGH','VERY_HIGH'];points=dict(zip(levels,[1,3,5,8]));
def example():
 a=[r.randint(2,12),r.randint(0,25),r.randint(2,250),r.randint(1,8),r.randint(0,6),r.randint(0,1),r.randint(0,5),r.randint(0,3)]
 score=(a[0]>=5)+(a[1]>=7)+(a[1]>=16)+(a[2]>=50)+(a[2]>=150)+(a[3]>=4)+(a[4]>=3)+2*a[5]+(a[6]>=2)+(a[7] in [0,1]);label=levels[0 if score<=3 else 1 if score<=6 else 2 if score<=9 else 3];return dict(zip(features,a)),label
train=[]
for i in range(3000):
 x,y=example();train.append(dict(sample_id=f'T{i+1:04}',**x,complexity=y,effort_points=points[y],source='SYNTHETIC_HEURISTIC'))
write('demo/complexity_training.csv',train)
# Distinct paraphrase templates, labels not legal determinations.
phrases=['The filing concerns {s}. Registry received pleadings and supporting records.','A dispute involving {s} was submitted for judicial consideration.','The registered matter relates to {s}; supporting documents were provided.','The applicant seeks relief in connection with {s}.','The case summary describes {s} and requests appropriate orders.','Proceedings arise from allegations or claims concerning {s}.']
classification=[]
for c in catrows:
 for i,t in enumerate(phrases):classification.append(dict(sample_id=f'C{len(classification)+1:04}',description=t.format(s=c['subcategory']),category=c['category'],subcategory=c['subcategory'],template_group=i,source='SYNTHETIC_TEMPLATE'))
write('demo/classification_training.csv',classification)
active=[]; cal=[]; loads=[]
for j in judges:
 jid=j['judge_id']; pool=j['court_pool']; selected=[x for x in catrows if x['demo_pool']==pool]
 for i in range(r.randint(65,125)):
  x,y=example();c=r.choice(selected); fraction=r.choice([.1,.2,.3,.4]); hours=round(points[y]*fraction,2)
  active.append(dict(case_id=f'ACTIVE-{len(active)+1:05}',judge_id=jid,court_id=j['court_id'],category=c['category'],subcategory=c['subcategory'],age_days=r.randint(1,900),**x,complexity=y,estimated_hours_in_horizon=hours,status='ACTIVE',source='SYNTHETIC'))
 # 20 work days, 6 scheduled judicial hours, synthetic leave and calendar commitments.
 for day in range(28):
  date=datetime.date(2026,12,7)+datetime.timedelta(days=day);working=6 if date.weekday()<5 else 0; leave=working if working and r.random()<.07 else 0; admin=1 if working and not leave else 0; booked=r.randint(0,4) if working and not leave else 0
  cal.append(dict(judge_id=jid,date=str(date),working_hours=working,leave_hours=leave,admin_hours=admin,booked_hearing_hours=booked,source='SYNTHETIC'))
 rows=[a for a in active if a['judge_id']==jid];days=[a for a in cal if a['judge_id']==jid];H=sum(a['working_hours']-a['leave_hours']-a['admin_hours'] for a in days);booked=sum(a['booked_hearing_hours'] for a in days);W=round(sum(a['estimated_hours_in_horizon'] for a in rows),2)
 loads.append(dict(judge_id=jid,horizon_start='2026-12-07',horizon_end='2027-01-03',pending_cases=len(rows),workload_hours=W,capacity_hours=H,booked_hearing_hours=booked,source='SYNTHETIC'))
write('demo/active_cases.csv',active);write('demo/judge_availability.csv',cal);write('demo/judge_workload.csv',loads)
# Each new filing has a registry-selected demo court; no automatic legal inference.
new=[]
for i,pool in enumerate(pools,1):
 c=next(x for x in catrows if x['demo_pool']==pool);court=next(x for x in courts if x['court_pool']==pool);x,y=example()
 new.append(dict(case_id=f'NEW-{i:03}',description='The case concerns '+c['subcategory'],category=c['category'],subcategory=c['subcategory'],district='CHENNAI',court_id=court['court_id'],proceeding=c['proceeding'],registry_verified=True,legal_route_verified=True,original_case_id=f'ORIG-{i:03}' if c['proceeding']=='APPEAL' else '',committal_verified=True if pool=='SESSIONS_TRIAL' else False,claim_value_inr=500000 if pool=='CIVIL_TRIAL' else '',police_station_code='D-1' if pool=='MAG_TRIAL' else '',**x,source='SYNTHETIC'))
write('demo/new_cases.csv',new)
write('demo/conflict_records.csv',[dict(case_id='NEW-001',judge_id=judges[0]['judge_id'],status='BLOCK',reason_code='DEMO_CONFLICT',source='SYNTHETIC')])
# Explicit clearance rows for each demo case / judge in court; missing clearance fails closed.
clear=[]
for c in new:
 for j in judges:
  if c['court_id']==j['court_id']:clear.append(dict(case_id=c['case_id'],judge_id=j['judge_id'],status='BLOCK' if c['case_id']=='NEW-001' and j==judges[0] else 'CLEAR',source='SYNTHETIC'))
write('demo/conflict_clearances.csv',clear)
write('demo/effort_mapping.csv',[dict(complexity=k,effort_points=v,prototype_hours_in_horizon=v,source='SYNTHETIC_ASSUMPTION') for k,v in points.items()])
write('demo/recommendations_template.csv',[dict(recommendation_id='',case_id='',judge_id='',score='',rule_version='',model_version='',status='',created_at='')]);write('demo/allocations_template.csv',[dict(allocation_id='',case_id='',judge_id='',authority_id='',approval_status='',approved_at='',source='EMPTY_TEMPLATE')]);write('demo/audit_logs_template.csv',[dict(event_id='',case_id='',actor_id='',action='',rule_version='',timestamp='',source='EMPTY_TEMPLATE')]);
print('postings',len(posts),'people',len(people),'stations',len(stations),'judges',len(judges),'active',len(active),'training',len(train),'classification',len(classification))
