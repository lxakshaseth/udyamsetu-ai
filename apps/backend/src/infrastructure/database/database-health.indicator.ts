import { Injectable } from '@nestjs/common';
import { PrismaService } from './prisma.service';
@Injectable()
export class DatabaseHealthIndicator {
  constructor(private readonly prisma: PrismaService) {}
  async isAvailable(): Promise<boolean> { try { await this.prisma.checkConnection(); return true; } catch { return false; } }
}
