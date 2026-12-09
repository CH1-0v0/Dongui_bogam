// Streamed work-plan requests (Server-Sent Events over a POST response).
// - `progress` events carry the real processing stage; `heartbeat` events only prove the connection is alive,
//   so the browser can tell "connected but waiting for the model or the law API" from "disconnected".
// - Each request has a browser-made requestId. Its status and result are kept for 3 minutes after it ends, keyed by a hash of
//   the CSRF cookie and the requestId, so only the same browser can read them. A reconnecting browser follows the
//   running request or collects the finished result; sending the same requestId again never runs the work twice.
// Records live in this isolate's memory and, best effort, in this data center's Cache API. Nothing else is stored.
// A finished request's record is kept 3 minutes; a running one until its 10-minute deadline plus 3 minutes.
export const jobTtl=180000;
const heartbeatMs=10000,pollMs=5000,deadlineMs=600000;
const jobs=new Map();
const encoder=new TextEncoder();

export const validRequestId=id=>typeof id==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id);
export const wantsStream=request=>(request.headers.get('Accept')||'').includes('text/event-stream');
export async function jobKey(owner,requestId){
 const digest=await crypto.subtle.digest('SHA-256',encoder.encode('work-request:'+owner+':'+requestId));
 return [...new Uint8Array(digest)].map(b=>b.toString(16).padStart(2,'0')).join('');
}
const storeUrl=(origin,key)=>new Request(origin+'/__work-request/'+key);
const snapshot=job=>({status:job.status,progress:job.progress,result:job.result,error:job.error});
function persist(job,origin,ctx){
 const edge=globalThis.caches?.default;if(!edge)return;
 const put=edge.put(storeUrl(origin,job.key),new Response(JSON.stringify(snapshot(job)),{headers:{'Content-Type':'application/json','Cache-Control':'max-age='+Math.ceil(((job.status==='running'?deadlineMs:0)+jobTtl)/1000)}})).catch(()=>{});
 ctx?.waitUntil?.(put);
}
export async function storedJob(key,origin){
 const edge=globalThis.caches?.default;if(!edge)return null;
 try{const response=await edge.match(storeUrl(origin,key));if(!response)return null;const value=await response.json();return ['running','done','error'].includes(value?.status)?value:null;}catch{return null;}
}
export const memoryJob=key=>{prune();return jobs.get(key)||null;};
function prune(){const now=Date.now();for(const [key,job] of jobs)if(job.status!=='running'&&job.expires<now)jobs.delete(key);}

// run(emit) performs the work; errorBody(error) turns a failure into {error,status} for the browser.
export function startJob({key,origin,ctx,run,errorBody}){
 prune();
 const existing=jobs.get(key);if(existing)return existing;
 const job={key,status:'running',progress:{stage:'received'},result:null,error:null,listeners:new Set(),expires:Date.now()+deadlineMs+jobTtl};
 jobs.set(key,job);
 const notify=(event,data)=>{for(const listener of [...job.listeners])listener(event,data);};
 const emit=event=>{
  const changed=event.stage!==job.progress.stage||event.state!==job.progress.state||('law' in event&&event.law!==job.progress.law);
  job.progress=event.stage===job.progress.stage?{...job.progress,...event}:{law:job.progress.law,...event};
  notify('progress',job.progress);
  if(changed)persist(job,origin,ctx);
 };
 persist(job,origin,ctx);
 let timer;
 const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>{const error=new Error('deadline');error.deadline=true;reject(error);},deadlineMs);});
 const task=(async()=>{
  try{
   const result=await Promise.race([run(emit),deadline]);
   emit({stage:'draft',state:'end'});
   job.status='done';job.result=result;notify('result',result);
  }catch(error){
   job.status='error';job.error=error?.deadline?{error:'응답을 완료하지 못했습니다. 처리 시간이 10분을 넘어 요청을 중단했습니다. 다시 시도해 주세요.',status:504}:errorBody(error);
   notify('error',job.error);
  }finally{
   clearTimeout(timer);job.expires=Date.now()+jobTtl;job.listeners.clear();persist(job,origin,ctx);
  }
 })();
 ctx?.waitUntil?.(task);
 return job;
}

function eventStream(headers,start){
 const {readable,writable}=new TransformStream();
 const writer=writable.getWriter();let open=true;const cleanups=[];
 const close=()=>{if(!open)return;open=false;for(const cleanup of cleanups)cleanup();writer.close().catch(()=>{});};
 const send=(event,data)=>{if(open)writer.write(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)).catch(close);};
 start({send,close,onClose:fn=>cleanups.push(fn)});
 return new Response(readable,{headers:{...headers,'Content-Type':'text/event-stream; charset=utf-8','Cache-Control':'no-store','X-Accel-Buffering':'no'}});
}
const finish=(send,close,record)=>{send(record.status==='done'?'result':'error',record.status==='done'?record.result:record.error);close();};

// Follow a job in this isolate: replay its current stage, then stream until it ends.
export function streamJob(job,headers){
 return eventStream(headers,({send,close,onClose})=>{
  send('progress',job.progress);
  if(job.status!=='running'){finish(send,close,job);return;}
  const listener=(event,data)=>{send(event,data);if(event!=='progress')close();};
  job.listeners.add(listener);onClose(()=>job.listeners.delete(listener));
  const beat=setInterval(()=>send('heartbeat',{at:Date.now()}),heartbeatMs);onClose(()=>clearInterval(beat));
 });
}

// Follow a job that another isolate runs: its stored record is checked every few seconds.
export function streamStored(key,origin,record,headers){
 return eventStream(headers,({send,close,onClose})=>{
  send('progress',record.progress);
  if(record.status!=='running'){finish(send,close,record);return;}
  let last=JSON.stringify(record.progress),missing=0;const until=Date.now()+deadlineMs+jobTtl;
  const tick=setInterval(async()=>{
   const current=await storedJob(key,origin);
   if(!current){if(++missing>=3||Date.now()>until){send('missing',{});close();}return;}
   missing=0;
   if(current.status!=='running'){finish(send,close,current);return;}
   const progress=JSON.stringify(current.progress);if(progress!==last){last=progress;send('progress',current.progress);}
   else send('heartbeat',{at:Date.now()});
  },pollMs);
  onClose(()=>clearInterval(tick));
 });
}

export function missingJob(headers){
 return eventStream(headers,({send,close})=>{send('missing',{});close();});
}
