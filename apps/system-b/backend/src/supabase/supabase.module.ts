import { Global, Module } from '@nestjs/common';
import { ResumeStorageService } from './resume-storage.service.js';
import { SupabaseService } from './supabase.service.js';

@Global()
@Module({
  providers: [SupabaseService, ResumeStorageService],
  exports: [SupabaseService, ResumeStorageService],
})
export class SupabaseModule {}
