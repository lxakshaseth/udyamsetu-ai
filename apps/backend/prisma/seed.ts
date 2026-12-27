import { PrismaClient, UserRole, RuleSetStatus, CaseStatus, ReadinessStatus, FactOrigin, FactStatus, EvidenceStatus, ExportType, TurnType } from '@prisma/client';
const prisma = new PrismaClient();
const id = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
async function main(): Promise<void> {
  if (!['development', 'test'].includes(process.env.NODE_ENV ?? '') || process.env.TRAINING_SEED_CONFIRM !== 'true') throw new Error('Set NODE_ENV to development or test and TRAINING_SEED_CONFIRM=true for an isolated non-production database');
  if (!process.env.DATABASE_URL || !process.env.DIRECT_URL) throw new Error('DATABASE_URL and DIRECT_URL are required');
  const timestamp = new Date('2025-01-01T00:00:00Z');
  await prisma.$transaction(async (tx) => {
    for (const [n, fullName, role] of [[1,'Fictional Owner One',UserRole.OWNER],[2,'Fictional Owner Two',UserRole.OWNER],[3,'Fictional Reviewer',UserRole.REVIEWER],[4,'Fictional Maintainer One',UserRole.RULE_MAINTAINER],[5,'Fictional Maintainer Two',UserRole.RULE_MAINTAINER]] as const) {
      await tx.user.upsert({where:{id:id(n)},update:{},create:{id:id(n),authUserId:id(n+100),fullName,role,preferredLanguage:'en'}});
    }
    await tx.journey.upsert({where:{id:id(10)},update:{},create:{id:id(10),code:'F1',name:'Fictional training journey',description:'Demonstration only; not official requirements.',jurisdiction:'fictional',version:'1',isTraining:true,isActive:true,configuration:{factRegistryVersion:'training-v1',allowedFactFields:['business_name','active_sites','employee_count','designated_contact','annual_turnover']}}});
    await tx.source.upsert({where:{id:id(11)},update:{},create:{id:id(11),sourceCode:'F1-SOURCE',title:'Fictional training reference',issuer:'Training',jurisdiction:'fictional',version:'1',effectiveFrom:timestamp,contentHash:'synthetic-training-source-v1',isTraining:true,reviewStatus:'REVIEWED'}});
    const rules = [
      ['S1','Exactly one active business site selects Route A'],
      ['S2','Two or more active business sites select Route B'],
      ['S3','A designated contact is required'],
      ['S4','An undefined temporary kiosk requires clarification'],
    ] as const;
    for (let i=0;i<rules.length;i++) { const [code,text]=rules[i]; await tx.passage.upsert({where:{id:id(20+i)},update:{},create:{id:id(20+i),sourceId:id(11),passageCode:code,section:'Training',clause:code,excerpt:text,normalizedText:text,contentHash:`training-${code}`,metadata:{fictional:true}}}); }
    await tx.ruleSet.upsert({where:{id:id(30)},update:{},create:{id:id(30),journeyId:id(10),version:'F1-v1',name:'F1-v1',description:'Fictional reviewed demonstration rules',status:RuleSetStatus.PUBLISHED,isTraining:true,createdById:id(4),reviewedById:id(5),publishedAt:timestamp}});
    for (let i=0;i<rules.length;i++) { const [code,text]=rules[i]; await tx.rule.upsert({where:{id:id(40+i)},update:{},create:{id:id(40+i),rulesetId:id(30),ruleCode:code,name:code,description:text,predicate:{fixture:code},exceptions:[],requiredEvidence:[],resultConfiguration:{},priority:i,isActive:true}}); await tx.rulePassage.upsert({where:{ruleId_passageId:{ruleId:id(40+i),passageId:id(20+i)}},update:{},create:{ruleId:id(40+i),passageId:id(20+i),relationshipType:'TRAINING_SOURCE'}}); }
    await tx.case.upsert({where:{id:id(50)},update:{},create:{id:id(50),ownerId:id(1),journeyId:id(10),caseReference:'F1',title:'F1',language:'en',status:CaseStatus.IN_PROGRESS,currentRevision:2,activeRulesetId:id(30)}});
    const snapshots=[{facts:{},evidence:[]},{facts:{activeSites:1,designatedContact:'confirmed'},evidence:['D1','C1']},{facts:{activeSites:2,designatedContact:'confirmed'},evidence:['D1','C1']}];
    for (let revision=0;revision<3;revision++) { const existing=await tx.caseVersion.findUnique({where:{caseId_revision:{caseId:id(50),revision}}}); if (!existing) await tx.caseVersion.create({data:{caseId:id(50),revision,confirmedFacts:snapshots[revision].facts,evidenceSnapshot:snapshots[revision].evidence,rulesetId:id(30),actorId:id(1),changeReason:'Fictional training fixture',changeSummary:{}}}); }
    await tx.turn.upsert({where:{id:id(60)},update:{},create:{id:id(60),caseId:id(50),actorId:id(1),turnNumber:1,type:TurnType.TEXT,language:'en',inputText:'Fictional training conversation',inputRevision:0,processingMetadata:{}}});
    await tx.factEvent.upsert({where:{id:id(61)},update:{},create:{id:id(61),caseId:id(50),turnId:id(60),fieldName:'designatedContact',typedValue:'confirmed',valueType:'string',origin:FactOrigin.USER_INPUT,status:FactStatus.CONFIRMED,revision:1,actorId:id(1)}});
    await tx.site.upsert({where:{id:id(62)},update:{},create:{id:id(62),caseId:id(50),siteReference:'site-1',siteName:'Fictional site 1',siteType:'BUSINESS',isActive:true,classificationStatus:'CONFIRMED',createdRevision:1}});
    await tx.site.upsert({where:{id:id(63)},update:{},create:{id:id(63),caseId:id(50),siteReference:'site-2',siteName:'Fictional site 2',siteType:'BUSINESS',isActive:true,classificationStatus:'CONFIRMED',createdRevision:2}});
    await tx.document.upsert({where:{id:id(64)},update:{},create:{id:id(64),caseId:id(50),uploadedById:id(1),originalFileName:'fictional-proof.pdf',objectKey:'training/F1/proof',bucketName:'training-only',mimeType:'application/pdf',fileSize:1,contentHash:'fictional-no-file',documentType:'TRAINING',status:'PROCESSED',metadata:{synthetic:true,noObjectExists:true}}});
    for (const [n,code,doc,fact,site] of [[65,'D1',id(64),null,id(62)],[66,'C1',null,id(61),null]] as const) await tx.evidence.upsert({where:{id:id(n)},update:{},create:{id:id(n),caseId:id(50),documentId:doc,factEventId:fact,siteId:site,requirementCode:code,status:EvidenceStatus.ACCEPTED,acceptedById:id(1),acceptedAt:timestamp,validFromRevision:1}});
    for (const revision of [1,2]) await tx.evaluation.upsert({where:{id:id(70+revision)},update:{},create:{id:id(70+revision),caseId:id(50),revision,rulesetId:id(30),route:revision===1?'A':'B',readinessStatus:revision===1?ReadinessStatus.READY:ReadinessStatus.BLOCKED,isReady:revision===1,blockers:revision===1?[]:['D2','L1'],missingRequirements:revision===1?[]:['D2','L1'],conflicts:[],changes:revision===1?[]:['route A to B'],explanation:{fictional:true,retained:['D1','C1'],next:revision===2?'Upload Site 2 proof':null}}});
    await tx.export.upsert({where:{id:id(80)},update:{},create:{id:id(80),caseId:id(50),evaluationId:id(71),generatedById:id(1),type:ExportType.APPLICATION_DRAFT,objectKey:'training/draft-r1',status:'SUPERSEDED',format:'JSON',supersededAt:timestamp}});
    await tx.auditLog.upsert({where:{id:id(81)},update:{},create:{id:id(81),actorId:id(1),caseId:id(50),action:'TRAINING_FIXTURE',entityType:'case',entityId:id(50),revision:2,requestId:'synthetic-seed',metadata:{synthetic:true}}});
  });
}
main().catch(() => { console.error('Seed failed; check configuration and database availability.'); process.exitCode=1; }).finally(async () => { await prisma.$disconnect(); });
