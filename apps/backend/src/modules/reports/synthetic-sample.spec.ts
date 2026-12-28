import { sampleData, renderSampleHtml } from './synthetic-sample';
describe('offline synthetic report sample',()=>{
 it.each(['en','hi','mr'] as const)('renders a clearly labeled %s sample without a saved decision',language=>{
  const data=sampleData(language),html=renderSampleHtml(language);
  expect(data.sample).toBe(true); expect(data.evaluationId).toBeNull(); expect(data.decision).toBeNull();
  expect(html).toContain(data.labels.label); expect(html).toContain('default-src'); expect(html).toContain('F1-SAMPLE');
 });
 it('rejects unknown languages',()=>expect(()=>sampleData('fr' as 'en')).toThrow());
});
