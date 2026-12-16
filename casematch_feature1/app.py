import os,secrets
from contextlib import asynccontextmanager
from fastapi import FastAPI,HTTPException,Header,Depends
from pydantic import BaseModel,Field,ConfigDict
from engine import classify,complexity,recommend_snapshot,model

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
