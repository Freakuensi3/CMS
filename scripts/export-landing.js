/**
 * Menyimpan isi database ke file landing.
 *   npm run export:landing -- ../Landing/data.js
 *     • Kalau file itu punya penanda /* SNAPSHOT:MULAI *​/ ... /* SNAPSHOT:SELESAI *​/ (data.js bawaan landing),
 *       hanya blok cadangan di antaranya yang diperbarui. Kode pemanggil API tidak disentuh.
 *     • Kalau tidak, file ditulis sebagai data.js statis lengkap (window.KARYA = ...).
 *   npm run export:landing        → export/data.js
 */
import fs from 'node:fs';
import path from 'node:path';
import { bangunPayloadPublik } from '../src/public-data.js';
import { pool } from '../src/db.js';

const target = path.resolve(process.argv[2] || 'export/data.js');
const MULAI = '/* SNAPSHOT:MULAI */';
const SELESAI = '/* SNAPSHOT:SELESAI */';

try {
  const data = await bangunPayloadPublik();
  // `contoh: false` tidak perlu ditulis, supaya file tetap ringkas
  for (const k of ['Narasi', 'buku', 'musik', 'project', 'partnership']) {
    data[k] = data[k].map((x) => (x.contoh ? x : Object.fromEntries(Object.entries(x).filter(([key]) => key !== 'contoh'))));
  }
  const json = JSON.stringify(data, null, 2);
  const stempel = new Date().toISOString();

  const ada = fs.existsSync(target) ? fs.readFileSync(target, 'utf8') : '';
  if (ada.includes(MULAI) && ada.includes(SELESAI)) {
    const awal = ada.indexOf(MULAI);
    const akhir = ada.indexOf(SELESAI) + SELESAI.length;
    const blok = `${MULAI}\n  // diperbarui otomatis oleh CMS pada ${stempel}\n  var SNAPSHOT = ${json.replace(/\n/g, '\n  ')};\n  ${SELESAI}`;
    fs.writeFileSync(target, ada.slice(0, awal) + blok + ada.slice(akhir));
    console.log(`Blok cadangan diperbarui di: ${target}`);
  } else {
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, `/* Dibuat otomatis oleh CMS (npm run export:landing) pada ${stempel}. */\nwindow.KARYA = ${json};\n`);
    console.log(`Tersimpan sebagai data.js statis: ${target}`);
  }
} finally {
  await pool.end();
}
