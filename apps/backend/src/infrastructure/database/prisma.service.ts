import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma, PrismaClient } from '@prisma/client';
import type { Environment } from '../../config/env';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  readonly configured: boolean;
  constructor(config: ConfigService<Environment, true>) {
    const url = config.get('DATABASE_URL', { infer: true });
    super({ datasources: { db: { url: url || 'postgresql://localhost:5432/unconfigured?schema=app&connect_timeout=3' } }, log: [] });
    this.configured = Boolean(url);
  }
  async onModuleDestroy(): Promise<void> { await this.$disconnect(); }
  async checkConnection(): Promise<void> {
    if (!this.configured) throw new Error('Database is not configured');
    await this.$queryRaw(Prisma.sql`SELECT 1`);
  }
}
