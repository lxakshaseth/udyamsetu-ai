/** Offline sample only. Never use for case data, decisions, or application drafts. */
export type SampleLanguage = 'en'|'hi'|'mr';
const text:Record<SampleLanguage,{title:string;label:string;status:string;heading:string;notice:string}> = {
 en:{title:'Illustrative readiness report',label:'TRAINING SAMPLE - NOT AN APPLICATION',status:'Illustrative status: blocked',heading:'Example information',notice:'Fictional sample only. No evaluation or approval has been made.'},
 hi:{title:'उदाहरण तैयारी रिपोर्ट',label:'प्रशिक्षण नमूना - आवेदन नहीं',status:'उदाहरण स्थिति: अवरुद्ध',heading:'उदाहरण जानकारी',notice:'यह काल्पनिक नमूना है। कोई मूल्यांकन या स्वीकृति नहीं दी गई है।'},
 mr:{title:'उदाहरण तयारी अहवाल',label:'प्रशिक्षण नमुना - अर्ज नाही',status:'उदाहरण स्थिती: अवरोधित',heading:'उदाहरण माहिती',notice:'हा काल्पनिक नमुना आहे. कोणतेही मूल्यांकन किंवा मंजुरी दिलेली नाही.'},
};
const escape=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c] ?? c));
export function sampleData(language:SampleLanguage) {
 if (!Object.hasOwn(text,language)) throw new Error('Unsupported sample language');
 return {schemaVersion:'1.0',sample:true,language,reference:'F1-SAMPLE',revision:2,evaluationId:null,decision:null,labels:text[language]};
}
export function renderSampleHtml(language:SampleLanguage) {
 const d=sampleData(language),t=d.labels;
 return `<!doctype html><html lang="${language}"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><title>${escape(t.title)}</title><style>
 @page{size:A4;margin:20mm 18mm}*{box-sizing:border-box}body{font-family:'Nirmala UI','Noto Sans Devanagari',Arial,sans-serif;color:#16304a;line-height:1.55;font-size:12pt}header{border-bottom:3px solid #0f766e;padding-bottom:14px}small{font-weight:bold;letter-spacing:.08em;color:#0f766e}.label{font-weight:700;color:#963a27;border:2px solid #bd6652;padding:10px;margin:22px 0}h1{font-size:26pt;line-height:1.2;margin:8px 0}h2{font-size:16pt;margin-top:30px}.grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}.card{background:#f1f7f5;padding:14px;overflow-wrap:anywhere}.notice{border-left:4px solid #0f766e;padding-left:14px;margin-top:28px}footer{margin-top:50px;border-top:1px solid #c5d4d0;padding-top:12px;color:#526a70;font-size:9pt}</style></head><body><header><small>UDYAMSETU AI</small><h1>${escape(t.title)}</h1><div>F1-SAMPLE · Revision 2</div></header><div class="label">${escape(t.label)}</div><h2>${escape(t.heading)}</h2><div class="grid"><div class="card">${escape(t.status)}</div><div class="card">F1-SAMPLE · 2</div></div><p class="notice">${escape(t.notice)}</p><footer>${escape(t.label)} · UdyamSetu AI</footer></body></html>`;
}
