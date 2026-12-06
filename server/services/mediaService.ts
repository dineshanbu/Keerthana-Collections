import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import multer from 'multer';

export type CatalogMedia = { imageUrl: string; mediaType: 'image' | 'video' };
export function validateMedia(input: unknown): CatalogMedia[] {
  if (!Array.isArray(input) || input.length < 1 || input.length > 10) throw new Error('Add between 1 and 10 photos/videos.');
  const items = input.map(item => {
    const imageUrl = String(typeof item === 'string' ? item : item?.imageUrl || '').trim();
    const mediaType = typeof item === 'string' ? 'image' : item?.mediaType;
    if (!['image', 'video'].includes(mediaType)) throw new Error('Choose photo or video for every media item.');
    if (!/^https?:\/\//i.test(imageUrl) && !/^\/(uploads|src\/assets|assets)\/[a-z0-9_./-]+$/i.test(imageUrl)) throw new Error('Use an uploaded file or an http/https media URL.');
    if (imageUrl.includes('..')) throw new Error('Invalid media URL.');
    return { imageUrl, mediaType } as CatalogMedia;
  });
  if (items[0].mediaType !== 'image') throw new Error('Photo 1 must be the catalog cover image.');
  return items;
}

export const mediaUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 30 * 1024 * 1024, files: 1 } });
export function saveMedia(file: Express.Multer.File) {
  const b = file.buffer;
  let ext = '';
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) ext = 'jpg';
  else if (b.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) ext = 'png';
  else if (b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') ext = 'webp';
  else if (/^GIF8[79]a$/.test(b.toString('ascii', 0, 6))) ext = 'gif';
  else if (b.toString('ascii', 4, 8) === 'ftyp' && /^(avif|avis)$/.test(b.toString('ascii', 8, 12))) ext = 'avif';
  else if (b.toString('ascii', 4, 8) === 'ftyp' && /^(isom|iso[2-9]|mp4[12]|avc1|M4V )$/.test(b.toString('ascii', 8, 12))) ext = 'mp4';
  else if (b.subarray(0,4).equals(Buffer.from([0x1a,0x45,0xdf,0xa3])) && b.subarray(0,256).includes(Buffer.from('webm'))) ext = 'webm';
  if (!ext) throw new Error('Upload a JPG, PNG, WebP, GIF, AVIF photo or MP4/WebM video.');
  const mediaType = ['mp4', 'webm'].includes(ext) ? 'video' : 'image';
  if (mediaType === 'image' && b.length > 10 * 1024 * 1024) throw new Error('Photos must be under 10 MB.');
  const name = `catalog-${crypto.randomUUID()}.${ext}`;
  fs.mkdirSync(path.resolve('uploads'), { recursive: true });
  fs.writeFileSync(path.resolve('uploads', name), b);
  return { imageUrl: `/uploads/${name}`, mediaType };
}
