import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Environment } from '../../config/env';
import { PrismaService } from './prisma.service';

@Injectable()
export class DatabaseHealthIndicator {
  private pending?:Promise<boolean>;
  constructor(private readonly prisma:PrismaService,private readonly config:ConfigService<Environment,true>) {}
  async isAvailable():Promise<boolean> {
    // A timed-out query cannot be cancelled through Prisma. Share it until it settles
    // so repeated readiness requests cannot create an unbounded number of probes.
    if(!this.pending) {
      const probe=Promise.resolve().then(()=>this.prisma.checkConnection()).then(()=>true,()=>false);
      this.pending=probe;
      void probe.then(()=>{if(this.pending===probe) this.pending=undefined;});
    }
    const probe=this.pending;
    let timer:ReturnType<typeof setTimeout>|undefined;
    try {
      return await Promise.race([probe,new Promise<boolean>(resolve=>{timer=setTimeout(()=>resolve(false),this.config.get('DATABASE_HEALTH_TIMEOUT_MS',{infer:true}));})]);
    } finally { if(timer) clearTimeout(timer); }
  }
}
