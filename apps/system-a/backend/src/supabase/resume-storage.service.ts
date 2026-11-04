import { Injectable, InternalServerErrorException, Logger } from '@nestjs/common';
import { SupabaseService } from './supabase.service.js';

export const RESUME_BUCKET = 'resumes';
/** Recruiters open resumes right away; short-lived links limit leaks. */
export const RECRUITER_RESUME_URL_TTL_SECONDS = 10 * 60;
/** Sent to System B, where HR may review days later. */
export const HRMS_RESUME_URL_TTL_SECONDS = 30 * 24 * 60 * 60;

/** Resumes live in a private bucket and are only ever shared via signed URLs. */
@Injectable()
export class ResumeStorageService {
  private readonly logger = new Logger(ResumeStorageService.name);

  constructor(private readonly supabase: SupabaseService) {}

  private get bucket() {
    return this.supabase.db.storage.from(RESUME_BUCKET);
  }

  async upload(path: string, file: Buffer, contentType: string): Promise<void> {
    const { error } = await this.bucket.upload(path, file, { contentType, upsert: false });
    if (error) {
      this.logger.error(`Resume upload failed: ${error.message}`);
      throw new InternalServerErrorException('Could not store the resume, please try again');
    }
  }

  /** Best effort; used to clean up after a failed application insert. */
  async remove(path: string): Promise<void> {
    const { error } = await this.bucket.remove([path]);
    if (error) this.logger.warn(`Could not delete orphaned resume ${path}: ${error.message}`);
  }

  async signedUrl(path: string, ttlSeconds: number): Promise<string> {
    const { data, error } = await this.bucket.createSignedUrl(path, ttlSeconds);
    if (error || !data) {
      this.logger.error(`Could not sign resume URL for ${path}: ${error?.message}`);
      throw new InternalServerErrorException('Could not generate a resume link');
    }
    return data.signedUrl;
  }
}
