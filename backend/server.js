require('dotenv').config();
const mongoose=require('mongoose');
const app=require('./app');
async function start(){
 if(!process.env.JWT_SECRET||process.env.JWT_SECRET.length<32)throw Error('Configure a JWT_SECRET of at least 32 characters');
 if(process.env.ALLOCATION_MODE&&process.env.ALLOCATION_MODE!=='SYNTHETIC')throw Error('Real judicial allocation is disabled');
 await mongoose.connect(process.env.MONGODB_URI);
 const hello=await mongoose.connection.db.admin().command({hello:1});
 if(!hello.setName&&hello.msg!=='isdbgrid')throw Error('MongoDB replica set required. Standalone allocation is disabled.');
 app.listen(process.env.PORT||5000,()=>console.log('CaseMatch synthetic Feature 1 API ready'));
}
start().catch(e=>{console.error(e.message);mongoose.disconnect();process.exitCode=1;});
