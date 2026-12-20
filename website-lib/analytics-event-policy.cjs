'use strict';

/**
 * First-party, consented event boundary. Each deployment supplies its own
 * public page/tap taxonomy and storage adapter; never share visitor IDs across sites.
 */
const UUID_V4=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const KINDS=new Set(['visit','view','tap','active_time']);
const FIELDS=new Set(['consent','visitorId','sessionId','kind','path','target','durationSeconds']);

function createEventPolicy({pages,targets,maxBytes=1024}){
 const allowedPages=new Set(pages),allowedTargets=new Set(targets);
 return function validate(req){
  if(req.method!=='POST')return 405;
  const h=req.headers||{};
  const host=String(h['x-forwarded-host']||h.host||'');
  const origin=String(h.origin||'');
  const local=host==='localhost:3000'||host==='127.0.0.1:3000';
  if(!host||(origin!=='https://'+host&&!(local&&origin==='http://'+host)))return 403;
  if(h['sec-gpc']==='1'||h.dnt==='1'||h.dnt==='yes'||(h['sec-fetch-site']&&h['sec-fetch-site']!=='same-origin')
    ||h.cookie!==undefined||h.authorization!==undefined)return 403;
  if(!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(String(h['content-type']||'')))return 415;
  if(Number(h['content-length']||0)>maxBytes)return 413;
  const o=req.body;
  if(!o||typeof o!=='object'||Array.isArray(o)||Buffer.byteLength(JSON.stringify(o),'utf8')>maxBytes
    ||Object.keys(o).some(k=>!FIELDS.has(k)))return 400;
  if(o.consent!==true||typeof o.visitorId!=='string'||!UUID_V4.test(o.visitorId)
    ||typeof o.sessionId!=='string'||!UUID_V4.test(o.sessionId)
    ||!KINDS.has(o.kind)||!allowedPages.has(o.path)
    ||(o.kind==='tap'? !allowedTargets.has(o.target):o.target!=null)
    ||(o.kind==='active_time'? !Number.isInteger(o.durationSeconds)||o.durationSeconds<1||o.durationSeconds>180:o.durationSeconds!=null))return 400;
  return 204;
 };
}
module.exports={createEventPolicy};
