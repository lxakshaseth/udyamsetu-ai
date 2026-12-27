import sharp from 'sharp';
import { ConfigService } from '@nestjs/config';
import { validateEnvironment, Environment } from '../src/config/env';
import { DocumentValidationService } from '../src/modules/documents/services/document-validation.service';
const service=new DocumentValidationService(new ConfigService<Environment,true>(validateEnvironment({})));
describe('document image validation',()=>{
 it.each([['png','image/png'],['jpeg','image/jpeg'],['webp','image/webp']] as const)('validates synthetic %s images',async(format,mime)=>{const file=await sharp({create:{width:2,height:2,channels:3,background:'white'}}).toFormat(format).toBuffer();const result=await service.validateImage(file,`test.${format}`,mime);expect(result.width).toBe(2);expect(result.sha256).toHaveLength(64);});
 it('rejects empty, corrupt, forged, and traversal inputs',async()=>{const file=await sharp({create:{width:1,height:1,channels:3,background:'white'}}).png().toBuffer();await expect(service.validateImage(Buffer.alloc(0),'test.png','image/png')).rejects.toMatchObject({status:422});await expect(service.validateImage(Buffer.from([137,80,78,71,13,10,26,10]),'test.png','image/png')).rejects.toMatchObject({status:422});await expect(service.validateImage(file,'test.jpg','image/jpeg')).rejects.toMatchObject({status:415});await expect(service.validateImage(file,'../test.png','image/png')).rejects.toMatchObject({status:422});});
 it('enforces image pixel limits',async()=>{const limited=new DocumentValidationService(new ConfigService<Environment,true>(validateEnvironment({DOCUMENT_MAX_IMAGE_PIXELS:'1'})));const file=await sharp({create:{width:2,height:2,channels:3,background:'white'}}).png().toBuffer();await expect(limited.validateImage(file,'test.png','image/png')).rejects.toMatchObject({status:422});});
});
