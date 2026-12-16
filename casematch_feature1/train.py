from pathlib import Path
import json, joblib,pandas as pd,sklearn
from sklearn.tree import DecisionTreeClassifier,export_text
from sklearn.model_selection import train_test_split, GroupShuffleSplit
from sklearn.metrics import accuracy_score, f1_score, classification_report
from sklearn.pipeline import make_pipeline
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from engine import FEATURES,P,D,M
M.mkdir(exist_ok=True)
d=pd.read_csv(D/'complexity_training.csv');X=d[FEATURES];y=d.complexity
Xtr,Xte,ytr,yte=train_test_split(X,y,test_size=.2,random_state=42,stratify=y)
tree=DecisionTreeClassifier(max_depth=8,min_samples_leaf=8,random_state=42,class_weight='balanced');tree.fit(Xtr,ytr);pred=tree.predict(Xte);joblib.dump(tree,M/'complexity.joblib');(M/'decision_tree_rules.txt').write_text(export_text(tree,feature_names=FEATURES,max_depth=8))
c=pd.read_csv(D/'classification_training.csv');tr,te=next(GroupShuffleSplit(n_splits=1,test_size=.33,random_state=42).split(c,groups=c.template_group)); clf=make_pipeline(TfidfVectorizer(ngram_range=(1,2),sublinear_tf=True),LogisticRegression(max_iter=1000,class_weight='balanced'));clf.fit(c.description.iloc[tr],c.category.iloc[tr]);p=clf.predict(c.description.iloc[te]);joblib.dump(clf,M/'classification.joblib')
report={'warning':'Synthetic heuristic/template agreement only; not real-world validation. Text split holds out wording templates but repeats subject terms.','sklearn_version':sklearn.__version__,'complexity':{'train':len(Xtr),'test':len(Xte),'label_counts':y.value_counts().to_dict(),'accuracy':accuracy_score(yte,pred),'macro_f1':f1_score(yte,pred,average='macro'),'report':classification_report(yte,pred,output_dict=True,zero_division=0)},'classification':{'train':len(tr),'test':len(te),'accuracy':accuracy_score(c.category.iloc[te],p),'macro_f1':f1_score(c.category.iloc[te],p,average='macro')}}
(M/'evaluation.json').write_text(json.dumps(report,indent=2));print(json.dumps({k:{a:b for a,b in v.items() if a!='report'} for k,v in report.items() if isinstance(v,dict)},indent=2))

# Provenance marker: never load the supplied serialized models without local retraining.
import hashlib
(M/'locally_trained.sha256').write_text('\n'.join(name+' '+hashlib.sha256((M/(name+'.joblib')).read_bytes()).hexdigest() for name in ['classification','complexity']))
