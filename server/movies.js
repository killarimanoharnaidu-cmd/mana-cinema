import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import multer from 'multer';
import { all, get, run } from './db.js';
import {
  MAX_POSTER_BYTES,
  MAX_VIDEO_BYTES,
  MOVIE_STATUSES,
  POSTER_DIR,
  POSTER_TYPES,
  VIDEO_DIR,
  VIDEO_TYPES,
} from './config.js';

const storage = multer.diskStorage({
  destination(req, file, cb) {
    const dir = file.fieldname === 'video' ? VIDEO_DIR : POSTER_DIR;
    fs.mkdir(dir, { recursive: true }, (err) => cb(err, dir));
  },
  filename(req, file, cb) {
    const map = file.fieldname === 'video' ? VIDEO_TYPES : POSTER_TYPES;
    const ext = map[file.mimetype] || path.extname(file.originalname || '').toLowerCase() || '';
    cb(null, `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${ext}`);
  },
});

function fileFilter(req, file, cb) {
  if (file.fieldname === 'poster') {
    if (POSTER_TYPES[file.mimetype]) return cb(null, true);
    return cb(new UploadError('Poster must be a JPG, PNG, WEBP, AVIF or GIF image.'));
  }
  if (file.fieldname === 'video') {
    if (VIDEO_TYPES[file.mimetype]) return cb(null, true);
    return cb(new UploadError('Video must be an MP4, WEBM, OGG, MOV or MKV file.'));
  }
  return cb(new UploadError(`Unexpected upload field "${file.fieldname}".`));
}

class UploadError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

const uploadFields = multer({
  storage,
  fileFilter,
  limits: { fileSize: MAX_VIDEO_BYTES, files: 2, fields: 20 },
}).fields([
  { name: 'poster', maxCount: 1 },
  { name: 'video', maxCount: 1 },
]);

function handleUpload(req, res) {
  return new Promise((resolve, reject) => {
    uploadFields(req, res, (err) => {
      if (!err) return resolve();
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          return reject(
            new UploadError(
              `File is too large. Videos may be up to ${Math.round(MAX_VIDEO_BYTES / (1024 * 1024))} MB.`,
              413,
            ),
          );
        }
        return reject(new UploadError(err.message));
      }
      return reject(err);
    });
  });
}

function uploadedFiles(req) {
  const files = req.files || {};
  return {
    poster: files.poster?.[0] || null,
    video: files.video?.[0] || null,
  };
}

function removeFile(filePath) {
  if (!filePath) return;
  try {
    fs.unlinkSync(filePath);
  } catch {
    /* already gone */
  }
}

function cleanupFiles(req) {
  const { poster, video } = uploadedFiles(req);
  removeFile(poster?.path);
  removeFile(video?.path);
}

function mediaPath(kind, filename) {
  return filename ? `/media/${kind}/${filename}` : null;
}

function serializePublic(row) {
  return {
    id: row.id,
    title: row.title,
    description: row.description || '',
    releaseYear: row.release_year === null ? null : Number(row.release_year),
    language: row.language || 'Telugu',
    extraInfo: row.extra_info || '',
    posterUrl: mediaPath('posters', row.poster_path),
    videoUrl: mediaPath('videos', row.video_path),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function serializeAdmin(row) {
  return {
    ...serializePublic(row),
    status: row.status,
    hasPoster: Boolean(row.poster_path),
    hasVideo: Boolean(row.video_path),
    videoSize: row.video_size === null ? null : Number(row.video_size),
  };
}

function validateMovieInput(body, { partial = false, files = {} } = {}) {
  const errors = [];
  const values = {};

  const has = (key) => Object.prototype.hasOwnProperty.call(body, key) && body[key] !== undefined;

  if (has('title') || !partial) {
    const title = String(body.title || '').trim();
    if (title.length < 1) errors.push('Movie title is required.');
    else if (title.length > 200) errors.push('Movie title must be 200 characters or fewer.');
    values.title = title;
  }

  if (has('description') || !partial) {
    const description = String(body.description || '').trim();
    if (description.length > 5000) errors.push('Description must be 5000 characters or fewer.');
    values.description = description;
  }

  if (has('releaseYear') || !partial) {
    const raw = String(body.releaseYear ?? '').trim();
    if (raw === '') {
      values.release_year = null;
    } else {
      const year = Number(raw);
      const currentYear = new Date().getFullYear() + 1;
      if (!Number.isInteger(year) || year < 1900 || year > currentYear) {
        errors.push(`Release year must be a whole number between 1900 and ${currentYear}.`);
      } else {
        values.release_year = year;
      }
    }
  }

  if (has('language') || !partial) {
    const language = String(body.language || '').trim() || 'Telugu';
    if (language.length > 60) errors.push('Language must be 60 characters or fewer.');
    values.language = language;
  }

  if (has('extraInfo') || !partial) {
    const extraInfo = String(body.extraInfo || '').trim();
    if (extraInfo.length > 1000) errors.push('Extra information must be 1000 characters or fewer.');
    values.extra_info = extraInfo;
  }

  if (has('status') || !partial) {
    const status = String(body.status || 'draft').trim().toLowerCase();
    if (!MOVIE_STATUSES.includes(status)) {
      errors.push(`Status must be one of: ${MOVIE_STATUSES.join(', ')}.`);
    } else {
      values.status = status;
    }
  }

  const { poster, video } = files;
  if (poster && poster.size > MAX_POSTER_BYTES) {
    errors.push(`Poster image must be ${Math.round(MAX_POSTER_BYTES / (1024 * 1024))} MB or smaller.`);
  }

  return { errors, values };
}

export function createPublicRouter() {
  const router = express.Router();

  router.get('/movies', (req, res) => {
    const q = String(req.query.q || '').trim();
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(48, Math.max(1, Number.parseInt(req.query.limit, 10) || 12));
    const offset = (page - 1) * limit;
    const like = `%${q.replace(/[%_]/g, (m) => `\\${m}`)}%`;

    const where = `status = 'published'${q ? " AND title LIKE ? ESCAPE '\\'" : ''}`;
    const params = q ? [like] : [];

    const totalRow = get(`SELECT COUNT(*) AS c FROM movies WHERE ${where}`, params);
    const total = Number(totalRow?.c || 0);
    const rows = all(
      `SELECT * FROM movies WHERE ${where} ORDER BY created_at DESC, rowid DESC LIMIT ? OFFSET ?`,
      [...params, limit, offset],
    );

    res.json({
      movies: rows.map(serializePublic),
      total,
      page,
      limit,
      hasMore: offset + rows.length < total,
    });
  });

  router.get('/movies/:id', (req, res) => {
    const row = get("SELECT * FROM movies WHERE id = ? AND status = 'published'", [req.params.id]);
    if (!row) {
      res.status(404).json({ error: 'Movie not found' });
      return;
    }
    res.json({ movie: serializePublic(row) });
  });

  return router;
}

export function createAdminRouter(requireAdmin) {
  const router = express.Router();
  router.use(requireAdmin);

  router.get('/movies', (req, res) => {
    const q = String(req.query.q || '').trim();
    const status = String(req.query.status || '').trim();
    const clauses = [];
    const params = [];
    if (q) {
      clauses.push("title LIKE ? ESCAPE '\\'");
      params.push(`%${q.replace(/[%_]/g, (m) => `\\${m}`)}%`);
    }
    if (MOVIE_STATUSES.includes(status)) {
      clauses.push('status = ?');
      params.push(status);
    }
    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const rows = all(`SELECT * FROM movies ${where} ORDER BY updated_at DESC, rowid DESC`, params);
    const counts = all('SELECT status, COUNT(*) AS c FROM movies GROUP BY status');
    const stats = { total: 0, draft: 0, published: 0, unpublished: 0 };
    for (const row of counts) {
      stats[row.status] = Number(row.c);
      stats.total += Number(row.c);
    }
    res.json({ movies: rows.map(serializeAdmin), stats });
  });

  router.get('/movies/:id', (req, res) => {
    const row = get('SELECT * FROM movies WHERE id = ?', [req.params.id]);
    if (!row) {
      res.status(404).json({ error: 'Movie not found' });
      return;
    }
    res.json({ movie: serializeAdmin(row) });
  });

  router.post('/movies', async (req, res, next) => {
    try {
      await handleUpload(req, res);
      const files = uploadedFiles(req);
      const { errors, values } = validateMovieInput(req.body || {}, { files });

      if (!files.poster) errors.push('A poster image is required so the movie card never shows a broken image.');
      if (errors.length) {
        cleanupFiles(req);
        res.status(400).json({ error: errors[0], errors });
        return;
      }

      const now = new Date().toISOString();
      const id = crypto.randomUUID();
      run(
        `INSERT INTO movies (id, title, description, release_year, language, extra_info,
           poster_path, video_path, video_size, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          values.title,
          values.description ?? '',
          values.release_year ?? null,
          values.language ?? 'Telugu',
          values.extra_info ?? '',
          files.poster.filename,
          files.video ? files.video.filename : null,
          files.video ? files.video.size : null,
          values.status ?? 'draft',
          now,
          now,
        ],
      );

      const row = get('SELECT * FROM movies WHERE id = ?', [id]);
      res.status(201).json({ movie: serializeAdmin(row) });
    } catch (err) {
      cleanupFiles(req);
      next(err);
    }
  });

  router.put('/movies/:id', async (req, res, next) => {
    try {
      const existing = get('SELECT * FROM movies WHERE id = ?', [req.params.id]);
      if (!existing) {
        res.status(404).json({ error: 'Movie not found' });
        return;
      }

      await handleUpload(req, res);
      const files = uploadedFiles(req);
      const { errors, values } = validateMovieInput(req.body || {}, { partial: true, files });
      if (errors.length) {
        cleanupFiles(req);
        res.status(400).json({ error: errors[0], errors });
        return;
      }

      const nextValues = {
        title: values.title ?? existing.title,
        description: values.description ?? existing.description,
        release_year: values.release_year !== undefined ? values.release_year : existing.release_year,
        language: values.language ?? existing.language,
        extra_info: values.extra_info ?? existing.extra_info,
        status: values.status ?? existing.status,
        poster_path: files.poster ? files.poster.filename : existing.poster_path,
        video_path: files.video ? files.video.filename : existing.video_path,
        video_size: files.video ? files.video.size : existing.video_size,
      };

      run(
        `UPDATE movies SET title = ?, description = ?, release_year = ?, language = ?, extra_info = ?,
           poster_path = ?, video_path = ?, video_size = ?, status = ?, updated_at = ?
         WHERE id = ?`,
        [
          nextValues.title,
          nextValues.description,
          nextValues.release_year,
          nextValues.language,
          nextValues.extra_info,
          nextValues.poster_path,
          nextValues.video_path,
          nextValues.video_size,
          nextValues.status,
          new Date().toISOString(),
          existing.id,
        ],
      );

      // Old media is removed only after the database write succeeded.
      if (files.poster && existing.poster_path) removeFile(path.join(POSTER_DIR, existing.poster_path));
      if (files.video && existing.video_path) removeFile(path.join(VIDEO_DIR, existing.video_path));

      const row = get('SELECT * FROM movies WHERE id = ?', [existing.id]);
      res.json({ movie: serializeAdmin(row) });
    } catch (err) {
      cleanupFiles(req);
      next(err);
    }
  });

  router.patch('/movies/:id/status', (req, res) => {
    const status = String(req.body?.status || '').trim().toLowerCase();
    if (!MOVIE_STATUSES.includes(status)) {
      res.status(400).json({ error: `Status must be one of: ${MOVIE_STATUSES.join(', ')}.` });
      return;
    }
    const existing = get('SELECT * FROM movies WHERE id = ?', [req.params.id]);
    if (!existing) {
      res.status(404).json({ error: 'Movie not found' });
      return;
    }
    run('UPDATE movies SET status = ?, updated_at = ? WHERE id = ?', [
      status,
      new Date().toISOString(),
      existing.id,
    ]);
    const row = get('SELECT * FROM movies WHERE id = ?', [existing.id]);
    res.json({ movie: serializeAdmin(row) });
  });

  router.delete('/movies/:id', (req, res) => {
    const existing = get('SELECT * FROM movies WHERE id = ?', [req.params.id]);
    if (!existing) {
      res.status(404).json({ error: 'Movie not found' });
      return;
    }
    run('DELETE FROM movies WHERE id = ?', [existing.id]);
    removeFile(existing.poster_path ? path.join(POSTER_DIR, existing.poster_path) : null);
    removeFile(existing.video_path ? path.join(VIDEO_DIR, existing.video_path) : null);
    res.json({ ok: true, id: existing.id });
  });

  return router;
}

export { UploadError };
