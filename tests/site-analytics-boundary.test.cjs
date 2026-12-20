const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../api/visitor-event.js'),'utf8');
const valid={consent:true,visitorId:'44444444-4444-4444-8444-444444444444',sessionId:'55555555-5555-4555-8555-555555555555',kind:'tap',path:'home',target:'link:interior'};
function handler(){
 let reads=0;const module={exports:{}};
 vm.runInNewContext(source,{module,exports:module.exports,require:(name)=>name.endsWith('analytics-event-policy.cjs')?require('../website-lib/analytics-event-policy.cjs'):({database:()=>({query:async()=>{reads++;return {rows:[{ok:true}]}}})}),console});
 return {call:module.exports,reads:()=>reads};
}
const res=()=>({statusCode:200,setHeader(){},status(n){this.statusCode=n;return this},end(){return this}});
const req=body=>({method:'POST',headers:{host:'rkn.test',origin:'https://rkn.test','content-type':'application/json','sec-fetch-site':'same-origin'},body});
test('server accepts only coarse fixed tap categories and rejects private-looking labels before DB access',async()=>{
 const h=handler();
 for(const target of ['9876543210','private-token','link:private-token','a@example.invalid','/Users/private/project']){
  const r=res();await h.call(req({...valid,target}),r);assert.equal(r.statusCode,400);
 }
 assert.equal(h.reads(),0);
 const r=res();await h.call(req(valid),r);assert.equal(r.statusCode,204);assert.equal(h.reads(),1);
});
test('consent, origin and sensitive-route gates reject before DB access',async()=>{
 const h=handler();
 for(const request of [req({...valid,consent:false}),req({...valid,path:'payment'}),{...req(valid),headers:{host:'rkn.test',origin:'https://other.invalid'}}]){
  const r=res();await h.call(request,r);assert.ok([400,403].includes(r.statusCode));
 }
 assert.equal(h.reads(),0);
});

test('production host never trusts a different localhost origin',async()=>{
 const h=handler();
 for(const origin of ['http://localhost:3000','http://rkn.test','https://rkn.test.evil.test']){
  const r=res();await h.call({...req(valid),headers:{host:'rkn.test',origin}},r);
  assert.equal(r.statusCode,403,origin);
 }
 assert.equal(h.reads(),0);
 const accepted=res();await h.call({...req(valid),headers:{host:'localhost:3000',origin:'http://localhost:3000','content-type':'application/json'}},accepted);
 assert.equal(accepted.statusCode,204);
});

test('privacy signals, credentials, cross-site fetches and unknown fields fail closed',async()=>{
 const h=handler();
 for(const extra of [{'sec-gpc':'1'},{dnt:'1'},{dnt:'yes'},{cookie:'example=value'},{authorization:'Bearer fake'},{'sec-fetch-site':'cross-site'}]){
  const request=req(valid);Object.assign(request.headers,extra);
  const r=res();await h.call(request,r);assert.equal(r.statusCode,403);
 }
 for(const body of [{...valid,formValue:'not allowed'},{...valid,target:null},{...valid,kind:'active_time',target:null,durationSeconds:0},{...valid,kind:'view',target:'button'}]){
  const r=res();await h.call(req(body),r);assert.equal(r.statusCode,400);
 }
 const invalid=req(valid);invalid.headers['content-type']='text/plain';
 const r=res();await h.call(invalid,r);assert.equal(r.statusCode,415);
 assert.equal(h.reads(),0);
});
test('reusable policy isolates configured site taxonomies',()=>{
 const {createEventPolicy}=require('../website-lib/analytics-event-policy.cjs');
 const other=createEventPolicy({pages:['landing'],targets:['quote']});
 assert.equal(other(req(valid)),400);
 assert.equal(other(req({...valid,path:'landing',target:'quote'})),204);
});
