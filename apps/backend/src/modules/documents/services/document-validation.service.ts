import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import sharp from 'sharp';
import { extname } from 'node:path';
import { createHash } from 'node:crypto';
import { ApplicationException, ErrorCode } from '../../../common/http';
import type { Environment } from '../../../config/env';
export interface ValidatedImage { displayName:string; mimeType:string; extension:string; size:number; width:number; height:number; sha256:string }
@Injectable()
export class DocumentValidationService {
 constructor(private readonly config:ConfigService<Environment,true>) {}
 async validateImage(input:Buffer,filename:string,declaredMime:string):Promise<ValidatedImage> {
  if(!Buffer.isBuffer(input) || input.length===0) throw new ApplicationException(422,ErrorCode.VALIDATION_ERROR,'File is empty');
  if(input.length>this.config.get('DOCUMENT_MAX_SIZE_MB',{infer:true})*1024*1024) throw new ApplicationException(413,ErrorCode.FILE_TOO_LARGE,'File is too large');
  const name=filename.normalize('NFKC');
  if(!name || name.length>255 || /[\u0000-\u001f\u007f/\\]/u.test(name) || name.includes('..')) throw new ApplicationException(422,ErrorCode.VALIDATION_ERROR,'Invalid filename');
  const ext=extname(name).toLowerCase().slice(1); const allowed=this.config.get('DOCUMENT_ALLOWED_TYPES',{infer:true}).split(',').map(x=>x.trim());
  if(!allowed.includes(ext)) throw new ApplicationException(415,ErrorCode.UNSUPPORTED_FILE_TYPE,'Unsupported file type');
  const png=input.length>=8 && input.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
  const jpeg=input.length>=3 && input[0]===0xff && input[1]===0xd8 && input[2]===0xff;
  const webp=input.length>=12 && input.toString('ascii',0,4)==='RIFF' && input.toString('ascii',8,12)==='WEBP';
  const format=png?'png':jpeg?'jpeg':webp?'webp':null;
  const extensionMatches=format==='jpeg' ? ['jpg','jpeg'].includes(ext) : ext===format;
  const mime=format==='jpeg'?'image/jpeg':format==='png'?'image/png':format==='webp'?'image/webp':null;
  if(!format || !extensionMatches || declaredMime!==mime) throw new ApplicationException(415,ErrorCode.UNSUPPORTED_FILE_TYPE,'Unsupported or mismatched file type');
  const maxPixels=this.config.get('DOCUMENT_MAX_IMAGE_PIXELS',{infer:true});
  try {
   const image=sharp(input,{failOn:'error',limitInputPixels:maxPixels,sequentialRead:true,animated:true}); const metadata=await image.metadata();
   if(metadata.format!==format || !metadata.width || !metadata.height || (metadata.pages ?? 1)!==1 || metadata.width*metadata.height>maxPixels) throw new Error('Invalid image');
   await image.raw().toBuffer();
   return {displayName:name,mimeType:mime,extension:ext,size:input.length,width:metadata.width,height:metadata.height,sha256:createHash('sha256').update(input).digest('hex')};
  } catch { throw new ApplicationException(422,ErrorCode.VALIDATION_ERROR,'Invalid or unsupported image'); }
 }
}
