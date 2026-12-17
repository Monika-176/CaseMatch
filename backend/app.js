const express=require('express');
const cors=require('cors');
const {protect}=require('./middleware/auth');
const app=express();
app.disable('x-powered-by');
app.use(cors({origin:process.env.FRONTEND_ORIGIN||'http://localhost:3000'}));
app.use(express.json({limit:'3mb'}));
app.use((req,res,next)=>{res.set('X-Content-Type-Options','nosniff');res.set('Cache-Control','no-store');next();});
// Bounded in-memory per-IP throttling for this single-process synthetic prototype.
const buckets=new Map();
app.use('/api',(req,res,next)=>{const now=Date.now();for(const [k,v]of buckets)if(now-v.start>60000)buckets.delete(k);const key=req.ip;const b=buckets.get(key)||{start:now,n:0};b.n++;buckets.set(key,b);if(b.n>Number(process.env.API_RATE_LIMIT||240))return res.status(429).json({success:false,message:'Too many requests; retry after one minute'});next();});
app.get('/api/health',(req,res)=>res.json({status:'ok',demo_only:true,feature:1}));
app.use('/api/auth',require('./feature1/demo-login'));
app.use('/api/auth',require('./routes/auth'));
app.use('/api',require('./feature1/routes'));
app.use('/api/schedule',require('./feature2/routes'));
app.use('/api/criminal-history',require('./feature3/routes'));
app.use('/api/precedents',require('./feature4/routes'));
app.use('/api/priority',require('./feature5/routes'));
app.use('/api/daily-summaries',require('./feature6/routes'));
app.use('/api/lawyers',require('./routes/lawyers'));
app.use('/api/hearings',require('./routes/hearings'));
app.use('/api/notifications',require('./routes/notifications'));
// Retain old module files and data, but do not mount unsafe/out-of-scope APIs.
app.use(['/api/crime-records','/api/ai','/api/leave','/api/chat','/api/judges','/api/dashboard'],protect,(req,res)=>res.status(410).json({success:false,message:'This module is unavailable in the current workspace'}));

app.use((req,res)=>res.status(404).json({success:false,message:'Route not found'}));
app.use((err,req,res,next)=>{const code=err.status||(err.name==='ValidationError'||err.name==='CastError'?400:500);if(code===500)console.error('Request failed:',err.name);res.status(code).json({success:false,message:code===500?'Request failed; no allocation should be assumed. Refresh and retry.':err.message});});
module.exports=app;
