/**
 * Penyimpanan berkas (EPUB & sampul). Driver bawaan: disk lokal.
 * Berkas diberi nama acak (uuid); mengganti berkas = nama baru, sehingga aman di-cache lama oleh CDN.
 * Untuk S3/R2/MinIO cukup ganti fungsi di bawah dengan versi yang menulis ke bucket,
 * lalu arahkan urlBerkas() ke domain CDN-mu.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config.js';

const akar = path.resolve(config.storageDir);
export const dir = { epub: path.join(akar, 'epub'), cover: path.join(akar, 'cover'), tmp: path.join(akar, 'tmp') };
export const POLA_KEY = { epub: /^[0-9a-f-]{36}\.epub$/, cover: /^[0-9a-f-]{36}\.webp$/ };

export async function siapkanStorage() {
  await Promise.all(Object.values(dir).map((d) => fs.promises.mkdir(d, { recursive: true })));
}

export const keyBaru = (ekstensi) => `${crypto.randomUUID()}.${ekstensi}`;
export const pathBerkas = (jenis, key) => {
  if (!POLA_KEY[jenis]?.test(key)) throw new Error('Nama berkas tidak valid');
  return path.join(dir[jenis], key);
};
export const urlBerkas = (jenis, key) => `${config.publicBaseUrl}/files/${jenis}/${key}`;

export async function pindahkan(tmpPath, jenis, key) {
  const tujuan = pathBerkas(jenis, key);
  await fs.promises.mkdir(dir[jenis], { recursive: true }); // folder dibuat ulang bila terhapus saat server berjalan
  try {
    await fs.promises.rename(tmpPath, tujuan);
  } catch (err) {
    if (err.code !== 'EXDEV') throw err; // beda disk: salin lalu hapus
    await fs.promises.copyFile(tmpPath, tujuan);
    await fs.promises.unlink(tmpPath);
  }
}
export async function simpanBuffer(buffer, jenis, key) {
  await fs.promises.mkdir(dir[jenis], { recursive: true });
  await fs.promises.writeFile(pathBerkas(jenis, key), buffer, { flag: 'wx' });
}
export async function hapus(jenis, key) {
  if (!key) return;
  await fs.promises.rm(pathBerkas(jenis, key), { force: true });
}
export async function hapusTmp(tmpPath) {
  if (tmpPath) await fs.promises.rm(tmpPath, { force: true });
}
