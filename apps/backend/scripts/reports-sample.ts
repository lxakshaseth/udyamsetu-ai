import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { renderSampleHtml, sampleData, SampleLanguage } from '../src/modules/reports/synthetic-sample';
import { illustrationData, IllustrationKind, renderIllustration } from '../src/modules/reports/synthetic-illustrations';

// Hard-coded fictional examples only. Never call this with private report content.
async function main() {
 const parent=resolve('artifacts','sample-reports'); mkdirSync(parent,{recursive:true});
 const destination=mkdtempSync(join(parent,'sample-'));
 const browser=await chromium.launch({headless:true,chromiumSandbox:true,...(process.env.CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.CHROMIUM_EXECUTABLE_PATH}:{})});
 async function render(name:string,html:string) {
  const context=await browser.newContext({javaScriptEnabled:false,serviceWorkers:'block'});
  try {
   await context.route('**/*',route=>route.abort());
   const page=await context.newPage(); page.setDefaultTimeout(30000);
   await page.setContent(html,{waitUntil:'load',timeout:30000});
   await page.evaluate(()=>document.fonts.ready);
   const data=await page.pdf({format:'A4',printBackground:true,timeout:30000});
   if(data.length>20*1024*1024 || data.subarray(0,5).toString()!=='%PDF-') throw new Error('Invalid sample PDF');
   writeFileSync(join(destination,name+'.pdf'),data);
  } finally { await context.close(); }
 }
 try {
  for(const language of ['en','hi','mr'] as SampleLanguage[]) {
   const name=`F1_Readiness_Revision_2_${language.toUpperCase()}`,html=renderSampleHtml(language);
   writeFileSync(join(destination,name+'.html'),html,'utf8');
   writeFileSync(join(destination,name+'.json'),JSON.stringify(sampleData(language),null,2)+'\n','utf8');
   await render(name,html);
  }
  const files:[IllustrationKind,string][]=[['DECISION_PACK','F1_Decision_Pack_Revision_2'],['DOCUMENT_CHECKLIST','F1_Document_Checklist_Revision_2'],['MOCK_APPLICATION','F1_Mock_Application_Revision_3'],['CLARIFICATION_NOTE','F1_Clarification_Note'],['REVISION_COMPARISON','F1_Revision_Comparison_1_2']];
  for(const [kind,name] of files) {
   const html=renderIllustration(kind); writeFileSync(join(destination,name+'.html'),html,'utf8');
   writeFileSync(join(destination,name+'.json'),JSON.stringify(illustrationData(kind),null,2)+'\n','utf8');
   await render(name,html);
  }
  console.log(`Synthetic samples: ${destination}`);
 } finally { await browser.close(); }
}
main().catch(()=>{console.error('Sample rendering failed; verify local Chromium and fonts.');process.exitCode=1;});
