export interface DocumentProcessingProvider { extract(input:unknown):Promise<never> }
/** No OCR or provider call is performed by this adapter. */
export class DisabledDocumentProvider implements DocumentProcessingProvider { async extract():Promise<never> { throw new Error('Document processing is disabled'); } }
