import fs from 'node:fs';
import { Router } from 'express';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import { config } from '../config.js';
import { query } from '../db.js';
import { POLA_KEY, pathBerkas } from '../lib/storage.js';

/**
 * Menyajikan EPUB dan sampul dari storage + gambar (art work/produk) dari database.
 * Hanya berkas milik buku/karya yang sedang ditampilkan (published) yang bisa diunduh.
 * CORS: epub.js di domain landing mengunduh EPUB dari sini, jadi domain landing harus ada di CORS_ORIGINS.
 */
const router = Router();
const corsOrigin = config.corsOrigins.includes('*') ? '*' : config.corsOrigins;
router.use(cors({
  origin: corsOrigin,
  methods: ['GET', 'HEAD', 'OPTIONS'],
  allowedHeaders: ['Range', 'If-None-Match', 'If-Range'],
  exposedHeaders: ['Content-Length', 'Content-Range', 'Accept-Ranges', 'ETag'],
  maxAge: 600
}));
router.use(rateLimit({ windowMs: 60_000, limit: 300, standardHeaders: 'draft-7', legacyHeaders: false }));

const KOLOM = { epub: 'epub_key', cover: 'cover_key' };
const MIME = { epub: 'application/epub+zip', cover: 'image/webp' };

router.get('/:jenis/:key', async (req, res, next) => {
  try {
    const { jenis, key } = req.params;
    if (!Object.hasOwn(KOLOM, jenis) || !POLA_KEY[jenis].test(key)) return res.status(404).end();
    // nama kolom berasal dari tabel KOLOM di atas, bukan dari input
    const { rowCount } = await query(`select 1 from buku where published and ${KOLOM[jenis]} = $1`, [key]);
    if (!rowCount) return res.status(404).end();

    res.set({
      'Content-Type': MIME[jenis],
      'Cache-Control': 'public, max-age=31536000, immutable', // nama berkas acak: berkas baru = nama baru
      'Cross-Origin-Resource-Policy': 'cross-origin',
      'X-Content-Type-Options': 'nosniff',
      'Content-Disposition': 'inline'
    });
    res.sendFile(pathBerkas(jenis, key), { acceptRanges: true, headers: {} }, (err) => {
      if (err && !res.headersSent) res.status(err.code === 'ENOENT' ? 404 : 500).end();
    });
  } catch (err) {
    next(err);
  }
});

export default router;
export const berkasAda = (jenis, key) => fs.existsSync(pathBerkas(jenis, key));
