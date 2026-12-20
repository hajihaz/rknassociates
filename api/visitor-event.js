const { database } = require('../website-lib/interior-backend');
const { createEventPolicy } = require('../website-lib/analytics-event-policy.cjs');

const validate=createEventPolicy({
 pages:['home','about','services','projects','contact','interior'],
 targets:['button','link','external-link','link:home','link:about','link:services','link:projects','link:contact','link:interior'],
});
// Best-effort per-instance burst cap: no IP address or fingerprint required.
let second=0,used=0;
module.exports=async function visitorEvent(req,res){
 res.setHeader('Cache-Control','no-store');
 res.setHeader('X-Content-Type-Options','nosniff');
 const status=validate(req);
 if(status!==204){if(status===405)res.setHeader('Allow','POST');return res.status(status).end();}
 const now=Math.floor(Date.now()/1000);
 if(now!==second){second=now;used=0;}
 if(++used>100)return res.status(429).end();
 const o=req.body;
 try{
  const result=await database().query(
    'select public.rkn_record_visit($1::uuid,$2::uuid,$3::text,$4::text,$5::text,$6::integer) as ok',
    [o.visitorId,o.sessionId,o.kind,o.path,o.target||null,o.durationSeconds??null]);
  if(!result.rows[0]?.ok)return res.status(429).end();
  return res.status(204).end();
 }catch(error){
  console.error('[visitor-analytics] unavailable',error.code||'database_error');
  return res.status(503).end();
 }
};
