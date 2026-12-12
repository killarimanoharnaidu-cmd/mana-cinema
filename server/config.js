import fs from 'node:fs';
import path from 'node:path';

export const ROOT_DIR = path.resolve(import.meta.dirname, '..');

/** All mutable state (SQLite file + uploaded media) lives under DATA_DIR. */
export const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.join(ROOT_DIR, 'data');

export const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
export const POSTER_DIR = path.join(UPLOAD_DIR, 'posters');
export const VIDEO_DIR = path.join(UPLOAD_DIR, 'videos');
export const DIST_DIR = path.join(ROOT_DIR, 'dist');

export const PORT = Number(process.env.PORT || 3000);
export const HOST = '0.0.0.0';

export const MAX_POSTER_BYTES = Number(process.env.MAX_POSTER_MB || 20) * 1024 * 1024;
export const MAX_VIDEO_BYTES = Number(process.env.MAX_VIDEO_MB || 2048) * 1024 * 1024;

export const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days
export const SESSION_COOKIE = 'mtc_session';

export const MOVIE_STATUSES = ['draft', 'published', 'unpublished'];

export const POSTER_TYPES = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/avif': '.avif',
  'image/gif': '.gif',
};

export const VIDEO_TYPES = {
  'video/mp4': '.mp4',
  'video/webm': '.webm',
  'video/ogg': '.ogv',
  'video/quicktime': '.mov',
  'video/x-matroska': '.mkv',
};

export function ensureStorageDirs() {
  for (const dir of [DATA_DIR, UPLOAD_DIR, POSTER_DIR, VIDEO_DIR]) {
    fs.mkdirSync(dir, { recursive: true });
  }
}
