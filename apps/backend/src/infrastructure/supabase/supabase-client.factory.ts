import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import type { Environment } from '../../config/env';
/** A fresh client is required for each authentication flow; never share mutable sessions. */
@Injectable()
export class SupabaseClientFactory {
  constructor(private readonly config: ConfigService<Environment,true>) {}
  createPublicClient(): SupabaseClient {
    const url=this.config.get('SUPABASE_URL',{infer:true}); const key=this.config.get('SUPABASE_PUBLISHABLE_KEY',{infer:true});
    if (!url || !key) throw new Error('Authentication provider is not configured');
    return createClient(url,key,{auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false}});
  }
}
