import { illustrationData, renderIllustration, IllustrationKind } from './synthetic-illustrations';
describe('fictional report illustrations',()=>{
 it.each(['DECISION_PACK','DOCUMENT_CHECKLIST','MOCK_APPLICATION','CLARIFICATION_NOTE','REVISION_COMPARISON'] as IllustrationKind[])('labels %s and contains no real evaluation',kind=>{
  const data=illustrationData(kind),html=renderIllustration(kind);
  expect(data.sample).toBe(true); expect(data.evaluationId).toBeNull();
  expect(html).toContain('FICTIONAL TRAINING SAMPLE'); expect(html).toContain(data.title);
 });
 it('watermarks the mock layout and marks the note unsent',()=>{
  expect(renderIllustration('MOCK_APPLICATION')).toContain('class="watermark"');
  expect(renderIllustration('CLARIFICATION_NOTE')).toContain('UNSENT');
 });
 it('rejects unsupported kinds',()=>expect(()=>illustrationData('OTHER' as IllustrationKind)).toThrow());
});
