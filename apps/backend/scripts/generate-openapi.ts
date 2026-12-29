import { writeFileSync } from 'node:fs';
import request from 'supertest';
import { Test } from '@nestjs/testing';
import { setupApp } from '../dist/app.setup';

async function main() {
 // Never load a developer's .env or contact external dependencies when generating docs.
 process.env.NODE_ENV='test';
 for(const name of ['SUPABASE_URL','SUPABASE_PUBLISHABLE_KEY','SUPABASE_SECRET_KEY','SUPABASE_JWT_ISSUER','SUPABASE_JWKS_URL','DATABASE_URL','DIRECT_URL']) process.env[name]='';
 process.env.GOOGLE_AUTH_ENABLED='false'; process.env.SWAGGER_ENABLED='true';
 const {AppModule}=await import('../dist/app.module');
 const module=await Test.createTestingModule({imports:[AppModule]}).compile();
 const app=module.createNestApplication({bodyParser:false});
 try {
  setupApp(app); await app.init();
  const response=await request(app.getHttpServer()).get('/docs-json');
  if(response.status!==200) throw new Error('OpenAPI unavailable');
  const document=response.body as {paths:Record<string,Record<string,{operationId?:string;summary?:string;tags?:string[]}>>};
  const rows=Object.entries(document.paths).flatMap(([path,methods])=>Object.entries(methods).filter(([method])=>['get','post','put','patch','delete'].includes(method)).map(([method,details])=>({method:method.toUpperCase(),path,summary:details.summary ?? '',tag:details.tags?.join(', ') ?? '',id:details.operationId ?? ''})));
  const ids=rows.map(x=>x.id).filter(Boolean);
  if(new Set(ids).size!==ids.length) throw new Error('Duplicate OpenAPI operation ID');
  rows.sort((a,b)=>a.path.localeCompare(b.path)||a.method.localeCompare(b.method));
  const escape=(s:string)=>s.replace(/\|/g,'\\|').replace(/\r?\n/g,' ');
  const lines=['# API inventory','',`Generated from the NestJS OpenAPI document in test configuration. ${rows.length} operations are registered.`, '', 'Public routes: the three health endpoints. All other routes require an authenticated session; roles and resource scopes are enforced by the application and are not fully expressed in OpenAPI. Mutating cookie requests remain blocked by the unfinished CSRF protocol. Authentication cannot currently issue sessions. See module documentation for exact limitations.', '', '| Method | Path | Group | Summary |','| --- | --- | --- | --- |',...rows.map(x=>`| ${x.method} | ${escape(x.path)} | ${escape(x.tag)} | ${escape(x.summary)} |`),''];
  writeFileSync('docs/openapi.json',JSON.stringify(document,null,2)+'\n');
  writeFileSync('docs/API_INVENTORY.md',lines.join('\n'));
  console.log(`Generated OpenAPI for ${rows.length} operations; operation IDs are unique.`);
 } finally {await app.close();}
}
main().catch(()=>{console.error('OpenAPI generation failed');process.exitCode=1;});
