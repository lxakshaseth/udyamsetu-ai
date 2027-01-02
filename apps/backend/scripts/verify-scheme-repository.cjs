// Synthetic integration test. Requires a freshly initialized disposable cluster.
const { Client } = require('pg');
const { PrismaClient, UserRole, UserStatus } = require('@prisma/client');
const { readdirSync, readFileSync } = require('node:fs');
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const assert = require('node:assert/strict');
const { SchemeEvidenceRepository } = require('../dist/modules/ai/scheme-evidence.repository');
const { SchemeRecommendationStatusService } = require('../dist/modules/ai/scheme-recommendation-status.service');

async function main() {
  const directory=process.env.AI08_TEST_CLUSTER, port=Number(process.env.AI08_TEST_PORT);
  if(!directory || !Number.isInteger(port) || port<1024 || port>65535) throw Error('Missing isolated cluster configuration');
  const client=new Client({host:'127.0.0.1',port,user:'audit_user',database:'postgres',connectionTimeoutMillis:5000});
  await client.connect();
  try {
    const actual=(await client.query('SHOW data_directory')).rows[0].data_directory;
    if(path.resolve(actual).toLowerCase()!==path.resolve(directory).toLowerCase()) throw Error('Unexpected PostgreSQL data directory');
    if((await client.query("SELECT 1 FROM pg_namespace WHERE nspname='app'")).rowCount) throw Error('Cluster is not empty');
    const root=path.join(__dirname,'../prisma/migrations');
    for(const migration of readdirSync(root,{withFileTypes:true}).filter(entry=>entry.isDirectory()).map(entry=>entry.name).sort()) {
      await client.query(readFileSync(path.join(root,migration,'migration.sql'),'utf8'));
    }
  } finally {await client.end();}
  const url=`postgresql://audit_user@127.0.0.1:${port}/postgres?schema=app`;
  const seed=spawnSync(process.execPath,[require.resolve('tsx/cli'),'prisma/seed.ts'],{cwd:path.join(__dirname,'..'),env:{...process.env,NODE_ENV:'test',TRAINING_SEED_CONFIRM:'true',DATABASE_URL:url,DIRECT_URL:url},encoding:'utf8',timeout:30000});
  if(seed.status!==0) throw Error('Synthetic seed failed');
  const db=new PrismaClient({datasources:{db:{url}}});
  const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
  try {
    await db.scheme.create({data:{id:id(901),code:'SYNTHETIC-ONLY',name:'Synthetic scheme'}});
    await db.schemeVersion.create({data:{id:id(902),schemeId:id(901),version:'v1',published:true,active:true,effectiveFrom:new Date('2025-01-01')}});
    await db.schemeVersionSource.create({data:{schemeVersionId:id(902),sourceId:id(11)}});
    await db.schemeAssessment.create({data:{id:id(903),schemeVersionId:id(902),evaluationId:id(72),status:'ELIGIBLE'}});
    const user={id:id(1),authUserId:id(101),sessionId:id(999),email:null,fullName:'Synthetic',preferredLanguage:'en',role:UserRole.OWNER,status:UserStatus.ACTIVE};
    const repository=new SchemeEvidenceRepository(db);
    const result=await repository.load(user,id(50),id(902),new Date('2026-01-01'),['agency.example']);
    assert.equal(result.eligibility,'UNKNOWN');
    assert.equal(result.revision,2);
    assert.equal(result.passages.length,4);
    assert(result.passages.every(p=>p.matchesOfficialPolicy===false));
    const statusService=new SchemeRecommendationStatusService({get:key=>key==='NODE_ENV'?'test':true},repository);
    assert.deepEqual(await statusService.get(user,id(50),id(902)),{caseId:id(50),inputRevision:2,status:'NOT_EVALUATED',eligibility:'UNKNOWN',recommendations:[]});
    await assert.rejects(statusService.get({...user,id:id(2)},id(50),id(902)));
    await assert.rejects(repository.load({...user,id:id(2)},id(50),id(902),new Date('2026-01-01')));
    const stale=await repository.load(user,id(50),id(902),new Date('2024-01-01'));
    assert.equal(stale.passages.length,0);
    await db.source.create({data:{id:id(904),sourceCode:'SYNTHETIC-REVIEWED',title:'Synthetic',issuer:'Synthetic',sourceUrl:'https://agency.example/source',jurisdiction:'fictional',version:'v1',effectiveFrom:new Date('2025-01-01'),contentHash:'synthetic',isTraining:false,reviewStatus:'REVIEWED'}});
    await db.passage.create({data:{id:id(905),sourceId:id(904),passageCode:'TEST',section:'Synthetic',clause:'TEST',excerpt:'Maximum assistance is ₹5 lakh.',normalizedText:'Synthetic',contentHash:'synthetic',metadata:{synthetic:true}}});
    await db.schemeVersionSource.create({data:{schemeVersionId:id(902),sourceId:id(904)}});
    const args=[user,id(50),id(902),2,id(905),'v1','Maximum assistance is ₹5 lakh.',new Date('2026-01-01'),['agency.example']];
    assert.equal(await repository.verifyCitation(...args),true);
    assert.equal(await repository.verifyCitation(...args.slice(0,3),1,...args.slice(4)),false);
    assert.equal(await repository.verifyCitation(...args.slice(0,6),'You are guaranteed ₹5 lakh.',...args.slice(7)),false);
    await db.source.update({where:{id:id(904)},data:{reviewStatus:'DRAFT'}});
    assert.equal(await repository.verifyCitation(...args),false);
    await db.source.update({where:{id:id(11)},data:{reviewStatus:'DRAFT'}});
    assert.equal((await repository.load(user,id(50),id(902),new Date('2026-01-01'))).passages.length,0);
    await db.source.update({where:{id:id(11)},data:{reviewStatus:'REVIEWED',effectiveUntil:new Date('2026-01-01')}});
    assert.equal((await repository.load(user,id(50),id(902),new Date('2026-01-01'))).passages.length,0);
    await db.schemeVersion.update({where:{id:id(902)},data:{active:false}});
    assert.equal((await repository.load(user,id(50),id(902),new Date('2026-01-01'))).passages.length,0);
    console.log('Repository owner scope, current sources and unknown eligibility passed on synthetic PostgreSQL');
  } finally {await db.$disconnect();}
}
main().catch(error=>{console.error('Repository verification failed:',error.message);process.exitCode=1;});
