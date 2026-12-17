import os,secrets
from contextlib import asynccontextmanager
from fastapi import FastAPI,HTTPException,Header,Depends
from pydantic import BaseModel,Field,ConfigDict
from engine import classify,complexity,recommend_snapshot,model
from scheduler import optimize_schedule,validate_edits
from retrieval import search_documents
from precedents import hybrid_search
from priority import evaluate_priorities
from summarizer import extract_document_text,summarize_case_proceeding,build_daily_report

@asynccontextmanager
async def lifespan(app):
 if not os.environ.get('ML_SERVICE_SECRET'):raise RuntimeError('ML_SERVICE_SECRET must be configured')
 model('classification');model('complexity')
 yield

app=FastAPI(title='CaseMatch synthetic Feature 1 internal service',lifespan=lifespan,docs_url=None,redoc_url=None)
def internal(x_service_secret:str=Header(default='')):
 expected=os.environ.get('ML_SERVICE_SECRET','')
 if not expected or not secrets.compare_digest(expected,x_service_secret):raise HTTPException(401,'Internal service authentication required')
class TextInput(BaseModel):
 model_config=ConfigDict(extra='forbid',strict=True)
 description:str=Field(min_length=1,max_length=10000)
class ComplexityInput(BaseModel):
 model_config=ConfigDict(extra='forbid',strict=True)
 parties:int=Field(ge=0,le=10000);witnesses:int=Field(ge=0,le=10000);documents:int=Field(ge=0,le=100000);issues:int=Field(ge=0,le=1000);charges:int=Field(ge=0,le=1000);expert_evidence:int=Field(ge=0,le=1);related_cases:int=Field(ge=0,le=1000);stage_code:int=Field(ge=0,le=3)
class Snapshot(BaseModel):
 model_config=ConfigDict(extra='forbid')
 case:dict;rules:list[dict];roster:list[dict];judges:list[dict];categories:list[dict];clearances:list[dict];conflicts:list[dict];workload:list[dict];planningDate:str;horizon:dict;original_case:dict|None=None
@app.get('/health')
def health():return {'status':'ok','demo_only':True}
@app.post('/classify',dependencies=[Depends(internal)])
def classify_case(x:TextInput):return classify(x.description)
@app.post('/complexity',dependencies=[Depends(internal)])
def complexity_case(x:ComplexityInput):return complexity(x.model_dump())
@app.post('/recommend',dependencies=[Depends(internal)])
def rec(x:Snapshot):
 try:return recommend_snapshot(x.model_dump())
 except (ValueError,KeyError,TypeError) as e:raise HTTPException(422,'Invalid validated snapshot: '+str(e))
class ScheduleOptimizeInput(BaseModel):
 model_config=ConfigDict(extra='allow')
 horizon_start:str|None=None
 horizon_days:int=Field(default=28,ge=1,le=60)
 preferences:dict={}
 leave_dates:list[str]=[]
 court_holidays:list[str]=[]
 existing_hearings:list[dict]=[]
 tasks:list[dict]=[]
class ScheduleValidateInput(BaseModel):
 model_config=ConfigDict(extra='allow')
 preferences:dict={}
 leave_dates:list[str]=[]
 court_holidays:list[str]=[]
 existing_hearings:list[dict]=[]
 edits:list[dict]=[]
@app.post('/schedule/optimize',dependencies=[Depends(internal)])
def schedule_optimize(x:ScheduleOptimizeInput):
 try:return optimize_schedule(x.model_dump())
 except (ValueError,KeyError,TypeError) as e:raise HTTPException(422,'Invalid scheduling input: '+str(e))
@app.post('/schedule/validate',dependencies=[Depends(internal)])
def schedule_validate(x:ScheduleValidateInput):
 try:return validate_edits(x.model_dump())
 except (ValueError,KeyError,TypeError) as e:raise HTTPException(422,'Invalid edit validation input: '+str(e))
class RetrievalSearchInput(BaseModel):
 model_config=ConfigDict(extra='allow')
 query:str=''
 documents:list[dict]=[]
@app.post('/retrieval/search',dependencies=[Depends(internal)])
def retrieval_search(x:RetrievalSearchInput):
 try:return {'results':search_documents(x.query,x.documents)}
 except (ValueError,KeyError,TypeError) as e:raise HTTPException(422,'Invalid retrieval search input: '+str(e))
class PrecedentSearchInput(BaseModel):
 model_config=ConfigDict(extra='allow')
 description:str=Field(min_length=1,max_length=10000)
 precedents:list[dict]=[]
 filters:dict={}
 top_k:int=Field(default=6,ge=1,le=20)
@app.post('/precedents/search',dependencies=[Depends(internal)])
def precedent_search(x:PrecedentSearchInput):
 try:return hybrid_search(x.description,x.precedents,x.filters,x.top_k)
 except (ValueError,KeyError,TypeError) as e:raise HTTPException(422,'Invalid precedent search input: '+str(e))
class PriorityEvalInput(BaseModel):
 model_config=ConfigDict(extra='allow')
 reference_date:str|None=None
 policy:dict={}
 cases:list[dict]=[]
@app.post('/priority/evaluate',dependencies=[Depends(internal)])
def priority_evaluate(x:PriorityEvalInput):
 try:return evaluate_priorities(x.model_dump())
 except (ValueError,KeyError,TypeError) as e:raise HTTPException(422,'Invalid priority input: '+str(e))
class ExtractDocInput(BaseModel):
 model_config=ConfigDict(extra='allow')
 filename:str
 mimetype:str=''
 content_base64:str
class SummarizeCaseInput(BaseModel):
 model_config=ConfigDict(extra='allow')
 case_number:str=''
 hearing_date:str=''
 case_stage:str=''
 case_status:str=''
 next_hearing:str=''
 sources:list[dict]=[]
 disable_llm:bool=False
class DailyReportInput(BaseModel):
 model_config=ConfigDict(extra='allow')
 report_date:str
 court_name:str=''
 summaries:list[dict]=[]
@app.post('/summarize/extract',dependencies=[Depends(internal)])
def summarize_extract(x:ExtractDocInput):
 try:return extract_document_text(x.filename,x.mimetype,x.content_base64)
 except (ValueError,KeyError,TypeError) as e:raise HTTPException(422,'Invalid document extraction input: '+str(e))
@app.post('/summarize/case',dependencies=[Depends(internal)])
def summarize_case(x:SummarizeCaseInput):
 try:return summarize_case_proceeding(x.model_dump())
 except (ValueError,KeyError,TypeError) as e:raise HTTPException(422,'Invalid case summary input: '+str(e))
@app.post('/summarize/daily-report',dependencies=[Depends(internal)])
def summarize_daily_report(x:DailyReportInput):
 try:return build_daily_report(x.report_date,x.court_name,x.summaries)
 except (ValueError,KeyError,TypeError) as e:raise HTTPException(422,'Invalid daily report input: '+str(e))
