"""Optional refresh on a network-enabled computer. Reference only, not an authorized roster."""
from pathlib import Path
import requests,pandas as pd
from io import StringIO
from bs4 import BeautifulSoup
from datetime import date
URL='https://chennai.dcourts.gov.in/list-of-judges/'
response=requests.get(URL,timeout=30,headers={'User-Agent':'CaseMatch academic reference collection/1.0'});response.raise_for_status()
soup=BeautifulSoup(response.text,'html.parser');rows=[]
for table in soup.find_all('table'):
 try: df=pd.read_html(StringIO(str(table)))[0]
 except ValueError: continue
 if len(df.columns)!=3:continue
 cols=[str(x).lower() for x in df.columns]
 if not any('designation' in x for x in cols):continue
 for name,designation,location in df.itertuples(index=False,name=None):
  rows.append({'public_name':name,'designation':designation,'location':location,'source_url':URL,'retrieved_on':str(date.today()),'status':'UNVALIDATED_PUBLIC_REFERENCE'})
if not rows:raise RuntimeError('Page structure changed or no data; inspect HTML manually')
p=Path(__file__).parent/'data/reference/public_postings_refresh.csv';pd.DataFrame(rows).to_csv(p,index=False);print(p,len(rows))
