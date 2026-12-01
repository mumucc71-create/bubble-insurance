// Only application-owned SQL reaches this adapter, never caller-supplied SQL.
export function pgQuery(input){
 let text=input.replace(/\bINTEGER\b/gi,'DOUBLE PRECISION');
 const ignore=/^INSERT OR IGNORE /i.test(text);if(ignore)text=text.replace(/^INSERT OR IGNORE /i,'INSERT ');
 let quote=false,n=0,out='';
 for(let i=0;i<text.length;i++){const c=text[i];if(c==="'"){if(quote&&text[i+1]==="'"){out+="''";i++;continue;}quote=!quote;}out+=c==='?'&&!quote?'$'+(++n):c;}
 if(ignore)out+=' ON CONFLICT DO NOTHING';
 return out;
}
export function adapters(sql){
 function prepare(query){let values=[];const q=pgQuery(query);const execute=async s=>s.unsafe(q,values);return {
  bind(...args){values=args.map(v=>v===undefined?null:v);return this;},
  async first(){return (await execute(sql))[0]||null;},async all(){return {results:Array.from(await execute(sql))};},
  async run(){const rows=await execute(sql);return {success:true,meta:{changes:rows.count||0},results:Array.from(rows)};},execute
 };}
 return {DB:{prepare,async batch(statements){return sql.begin(async tx=>{const out=[];for(const s of statements){const rows=await s.execute(tx);out.push({results:Array.from(rows),meta:{changes:rows.count||0}});}return out;});}},BUCKET:{
  async get(key){const r=await sql`SELECT value FROM insurance_app.records WHERE key=${key}`;return r.length?{json:async()=>r[0].value}:null;},
  async put(key,value,opts){await sql`INSERT INTO insurance_app.records(key,value,metadata) VALUES(${key},${sql.json(JSON.parse(value))},${sql.json(opts.customMetadata||{})}) ON CONFLICT(key) DO UPDATE SET value=excluded.value,metadata=excluded.metadata`;},
  async list({prefix,limit}){const rows=await sql`SELECT key,metadata FROM insurance_app.records WHERE left(key,${prefix.length})=${prefix} ORDER BY key LIMIT ${limit+1}`;return {objects:rows.slice(0,limit).map(r=>({key:r.key,customMetadata:r.metadata})),truncated:rows.length>limit};}
 }};
}
