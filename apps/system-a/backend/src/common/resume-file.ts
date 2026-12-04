import { BadRequestException } from '@nestjs/common';
import { RESUME_MAX_BYTES, RESUME_MIME_TYPES } from '@bluetech/shared';

type ResumeMime = (typeof RESUME_MIME_TYPES)[number];

/** File signatures, so a renamed executable can't pass as a PDF. */
const SIGNATURES: Record<ResumeMime, { bytes: number[]; ext: string }> = {
  'application/pdf': { bytes: [0x25, 0x50, 0x44, 0x46], ext: '.pdf' }, // %PDF
  'application/msword': { bytes: [0xd0, 0xcf, 0x11, 0xe0], ext: '.doc' }, // OLE2
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': {
    bytes: [0x50, 0x4b, 0x03, 0x04], // ZIP
    ext: '.docx',
  },
};

export interface UploadedResume {
  buffer: Buffer;
  mimetype: string;
  size: number;
  originalname: string;
}

/** Validates the upload and returns the extension to store it under. */
export function validateResume(file: UploadedResume | undefined): { ext: string; mime: ResumeMime } {
  if (!file) throw new BadRequestException('A resume file is required (form field "resume")');
  if (file.size === 0) throw new BadRequestException('The resume file is empty');
  if (file.size > RESUME_MAX_BYTES) {
    throw new BadRequestException(`The resume must be at most ${RESUME_MAX_BYTES / 1024 / 1024} MB`);
  }
  const mime = file.mimetype as ResumeMime;
  const signature = SIGNATURES[mime];
  if (!signature) throw new BadRequestException('The resume must be a PDF, DOC or DOCX file');
  if (!signature.bytes.every((byte, i) => file.buffer[i] === byte)) {
    throw new BadRequestException('The resume file content does not match its type');
  }
  return { ext: signature.ext, mime };
}
