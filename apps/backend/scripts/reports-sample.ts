import { mkdirSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { renderSampleHtml, sampleData, SampleLanguage } from '../src/modules/reports/synthetic-sample';

// Fixed fictional data only; this is not a report worker and accepts no case data.
const executable=process.env.CHROMIUM_EXECUTABLE_PATH;
if(!executable) throw new Error('Set CHROMIUM_EXECUTABLE_PATH to a local Chromium-compatible browser');
const parent=resolve('output','reports'); mkdirSync(parent,{recursive:true});
const destination=mkdtempSync(join(parent,'sample-'));
const profile=mkdtempSync(join(tmpdir(),'udyamsetu-report-sample-'));
try {
 for(const language of ['en','hi','mr'] as SampleLanguage[]) {
  const html=join(destination,`sample-${language}.html`),pdf=join(destination,`sample-${language}.pdf`);
  writeFileSync(html,renderSampleHtml(language),'utf8');
  writeFileSync(join(destination,`sample-${language}.json`),JSON.stringify(sampleData(language),null,2)+'\n','utf8');
  execFileSync(executable,['--headless','--disable-gpu','--disable-extensions','--disable-background-networking','--no-first-run','--no-default-browser-check','--host-resolver-rules=MAP * ~NOTFOUND',`--user-data-dir=${profile}`,'--no-pdf-header-footer',`--print-to-pdf=${pdf}`,pathToFileURL(html).href],{timeout:30000,stdio:'ignore'});
 }
 console.log(`Synthetic samples: ${destination}`);
} finally { rmSync(profile,{recursive:true,force:true}); }
