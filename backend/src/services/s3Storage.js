// backend/src/services/s3Storage.js
// Serviciu complet pentru integrarea cu Object Storage compatibil S3 (MinIO / AWS S3)
// Gestionare bucket, validare Magic Bytes și upload imagine + thumbnail WebP cu Sharp.

const {
  S3Client,
  CreateBucketCommand,
  HeadBucketCommand,
  PutBucketPolicyCommand,
  PutObjectCommand,
  HeadObjectCommand
} = require('@aws-sdk/client-s3');
const sharp = require('sharp');
const path = require('path');

const S3_ENDPOINT = process.env.S3_ENDPOINT || 'http://minio:9000';
const S3_PUBLIC_URL = process.env.S3_PUBLIC_URL || 'http://localhost:9000';
const S3_REGION = process.env.S3_REGION || 'eu-central-1';
const S3_BUCKET = process.env.S3_BUCKET || 'rentcam-media';
const S3_ACCESS_KEY = process.env.S3_ACCESS_KEY || 'rentcam_minio';
const S3_SECRET_KEY = process.env.S3_SECRET_KEY || 'rentcam_minio_secret_2026';
const S3_FORCE_PATH_STYLE = process.env.S3_FORCE_PATH_STYLE === 'false' ? false : true;

// Configurare client S3 compatibil AWS și MinIO
const s3Client = new S3Client({
  region: S3_REGION,
  endpoint: S3_ENDPOINT,
  credentials: {
    accessKeyId: S3_ACCESS_KEY,
    secretAccessKey: S3_SECRET_KEY
  },
  forcePathStyle: S3_FORCE_PATH_STYLE
});

/**
 * Validare strictă buffer imagine prin Magic Bytes (semnătură binară).
 * Acceptă exclusiv imagini reale: JPEG, PNG, WebP, AVIF (max 5 MB).
 */
function valideazaImagineBuffer(buffer, mimetype, originalname) {
  if (!buffer || !Buffer.isBuffer(buffer)) {
    throw new Error('Fișierul încărcat este invalid sau gol.');
  }

  // Verificare limită 5 MB (5 * 1024 * 1024 bytes)
  const MAX_SIZE = 5 * 1024 * 1024;
  if (buffer.length > MAX_SIZE) {
    throw new Error('Dimensiunea fișierului depășește limita maximă permisă de 5 MB.');
  }

  if (buffer.length < 12) {
    throw new Error('Fișierul este prea mic pentru a fi o imagine validă.');
  }

  let tipDetectat = null;
  let extensieDetectata = null;

  // 1. JPEG: FF D8 FF
  if (buffer[0] === 0xFF && buffer[1] === 0xD8 && buffer[2] === 0xFF) {
    tipDetectat = 'image/jpeg';
    extensieDetectata = 'jpg';
  }
  // 2. PNG: 89 50 4E 47 0D 0A 1A 0A
  else if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4E &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0D &&
    buffer[5] === 0x0A &&
    buffer[6] === 0x1A &&
    buffer[7] === 0x0A
  ) {
    tipDetectat = 'image/png';
    extensieDetectata = 'png';
  }
  // 3. WebP: RIFF....WEBP (bytes 0-3 = "RIFF", bytes 8-11 = "WEBP")
  else if (
    buffer.toString('ascii', 0, 4) === 'RIFF' &&
    buffer.toString('ascii', 8, 12) === 'WEBP'
  ) {
    tipDetectat = 'image/webp';
    extensieDetectata = 'webp';
  }
  // 4. AVIF: ftypavif sau ftypavis în header-ul ISO Base Media File Format (bytes 4-12)
  else if (
    buffer.toString('ascii', 4, 8) === 'ftyp' &&
    (buffer.toString('ascii', 8, 12) === 'avif' || buffer.toString('ascii', 8, 12) === 'avis')
  ) {
    tipDetectat = 'image/avif';
    extensieDetectata = 'avif';
  }

  if (!tipDetectat) {
    throw new Error('Format fișier nepermis. Semnătura binară nu corespunde unei imagini reale (JPEG, PNG, WebP sau AVIF).');
  }

  // Verificare suplimentară a mimetype-ului trimis de client
  const tipuriPermise = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];
  if (mimetype && !tipuriPermise.includes(mimetype.toLowerCase())) {
    throw new Error(`Tip MIME nepermis (${mimetype}).`);
  }

  return {
    valid: true,
    mimetype: tipDetectat,
    extensie: extensieDetectata
  };
}

/**
 * Verifică existența bucket-ului S3.
 * Dacă nu există, îl creează și configurează politica IAM public-read (GetObject).
 */
async function ensureBucketExists() {
  try {
    try {
      await s3Client.send(new HeadBucketCommand({ Bucket: S3_BUCKET }));
      console.log(`[S3] Bucket-ul '${S3_BUCKET}' este accesibil.`);
    } catch (err) {
      // 404 sau NoSuchBucket -> încercăm crearea
      console.log(`[S3] Bucket-ul '${S3_BUCKET}' nu există. Se creează acum...`);
      try {
        await s3Client.send(new CreateBucketCommand({ Bucket: S3_BUCKET }));
        console.log(`[S3] Bucket-ul '${S3_BUCKET}' a fost creat cu succes.`);
      } catch (createErr) {
        console.warn(`[S3] Notificare la crearea bucket-ului:`, createErr.message);
      }
    }

    // Setăm politica publică de citire pentru ca imaginile să poată fi accesate direct prin S3_PUBLIC_URL
    const publicReadPolicy = {
      Version: '2012-10-17',
      Statement: [
        {
          Sid: 'PublicReadGetObject',
          Effect: 'Allow',
          Principal: '*',
          Action: ['s3:GetObject'],
          Resource: [`arn:aws:s3:::${S3_BUCKET}/*`]
        }
      ]
    };

    try {
      await s3Client.send(new PutBucketPolicyCommand({
        Bucket: S3_BUCKET,
        Policy: JSON.stringify(publicReadPolicy)
      }));
      console.log(`[S3] Politica de acces public (s3:GetObject) a fost aplicată pe bucket-ul '${S3_BUCKET}'.`);
    } catch (policyErr) {
      console.warn(`[S3] Notificare la aplicarea politicii de acces:`, policyErr.message);
    }

    // Seed demonstrativ: dacă nu există, încărcăm 3 imagini demonstrative curate pentru catalog/banner
    await incarcaImaginiDemo();
  } catch (err) {
    console.error(`[S3] Eroare critică la inițializarea bucket-ului '${S3_BUCKET}':`, err.message);
  }
}

/**
 * Construiește URL-ul public accesibil din browser pentru un obiect S3.
 */
function buildPublicUrl(key) {
  const base = S3_PUBLIC_URL.replace(/\/+$/, '');
  const cleanKey = key.replace(/^\/+/, '');
  // Dacă S3_PUBLIC_URL conține deja numele bucket-ului sau este o cale relativă de proxy (ex: /rentcam-media)
  if (base.endsWith(`/${S3_BUCKET}`) || base === `/${S3_BUCKET}`) {
    return `${base}/${cleanKey}`;
  }
  return `${base}/${S3_BUCKET}/${cleanKey}`;
}

/**
 * Încărcare imagine în S3 împreună cu generarea și încărcarea automată a thumbnail-ului WebP.
 * @param {Object} params
 * @param {Buffer} params.buffer
 * @param {string} params.originalname
 * @param {string} params.mimetype
 * @param {string} [params.folder='echipamente']
 * @returns {Promise<{ url: string, thumbnailUrl: string, key: string, thumbnailKey: string }>}
 */
async function uploadImageWithThumbnail({ buffer, originalname, mimetype, folder = 'echipamente' }) {
  // Validare Magic Bytes
  const validare = valideazaImagineBuffer(buffer, mimetype, originalname);

  // Normalizare nume fișier (slug curat)
  const numeBaza = path.basename(originalname || 'imagine', path.extname(originalname || ''));
  const slug = numeBaza
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'foto';

  const timestamp = Date.now();
  const ext = validare.extensie;
  const originalKey = `${folder}/${timestamp}-${slug}.${ext}`;
  const thumbnailKey = `${folder}/thumbs/${timestamp}-${slug}-thumb.webp`;

  // 1. Upload imagine originală în S3
  await s3Client.send(new PutObjectCommand({
    Bucket: S3_BUCKET,
    Key: originalKey,
    Body: buffer,
    ContentType: validare.mimetype
  }));

  // 2. Generare thumbnail WebP 480x360 cu Sharp (fit cover)
  const thumbnailBuffer = await sharp(buffer)
    .resize(480, 360, { fit: 'cover', position: 'center' })
    .webp({ quality: 80 })
    .toBuffer();

  // 3. Upload thumbnail în S3
  await s3Client.send(new PutObjectCommand({
    Bucket: S3_BUCKET,
    Key: thumbnailKey,
    Body: thumbnailBuffer,
    ContentType: 'image/webp'
  }));

  return {
    url: buildPublicUrl(originalKey),
    thumbnailUrl: buildPublicUrl(thumbnailKey),
    key: originalKey,
    thumbnailKey: thumbnailKey
  };
}

/**
 * Verifică dacă o cheie există în S3
 */
async function objectExists(key) {
  try {
    await s3Client.send(new HeadObjectCommand({
      Bucket: S3_BUCKET,
      Key: key
    }));
    return true;
  } catch (err) {
    return false;
  }
}

/**
 * Încarcă 3 imagini demonstrative curate pentru cardurile din bannerul Hero al Catalogului.
 */
async function incarcaImaginiDemo() {
  const imaginiDemo = [
    {
      key: 'echipamente/demo-sony-fx3.webp',
      thumbKey: 'echipamente/thumbs/demo-sony-fx3-thumb.webp',
      label: 'Sony FX3 Cinema Line',
      color: '#1E293B',
      accent: '#E11D48',
      text: 'SONY FX3'
    },
    {
      key: 'echipamente/demo-canon-r5c.webp',
      thumbKey: 'echipamente/thumbs/demo-canon-r5c-thumb.webp',
      label: 'Canon EOS R5 C',
      color: '#0F172A',
      accent: '#F97316',
      text: 'CANON R5 C'
    },
    {
      key: 'echipamente/demo-aputure-300d.webp',
      thumbKey: 'echipamente/thumbs/demo-aputure-300d-thumb.webp',
      label: 'Aputure LS 300d II',
      color: '#18181B',
      accent: '#F59E0B',
      text: 'APUTURE 300D'
    }
  ];

  for (const demo of imaginiDemo) {
    const exists = await objectExists(demo.key);
    if (!exists) {
      try {
        // Generăm un SVG profesional curat cu Sharp
        const svgContent = `
          <svg width="800" height="600" xmlns="http://www.w3.org/2000/svg">
            <defs>
              <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stop-color="${demo.color}" />
                <stop offset="100%" stop-color="#020617" />
              </linearGradient>
            </defs>
            <rect width="100%" height="100%" fill="url(#bg)" />
            <circle cx="400" cy="270" r="160" fill="none" stroke="${demo.accent}" stroke-width="8" opacity="0.8" />
            <circle cx="400" cy="270" r="110" fill="none" stroke="#FFFFFF" stroke-width="4" opacity="0.4" />
            <circle cx="400" cy="270" r="60" fill="${demo.accent}" opacity="0.9" />
            <text x="400" y="490" font-family="system-ui, sans-serif" font-size="34" font-weight="800" fill="#FFFFFF" text-anchor="middle" letter-spacing="1.5">${demo.text}</text>
            <text x="400" y="530" font-family="system-ui, sans-serif" font-size="18" font-weight="600" fill="#94A3B8" text-anchor="middle">RentCam Professional Gear</text>
          </svg>
        `;

        const fullBuffer = await sharp(Buffer.from(svgContent))
          .webp({ quality: 90 })
          .toBuffer();

        const thumbBuffer = await sharp(fullBuffer)
          .resize(480, 360, { fit: 'cover' })
          .webp({ quality: 80 })
          .toBuffer();

        await s3Client.send(new PutObjectCommand({
          Bucket: S3_BUCKET,
          Key: demo.key,
          Body: fullBuffer,
          ContentType: 'image/webp'
        }));

        await s3Client.send(new PutObjectCommand({
          Bucket: S3_BUCKET,
          Key: demo.thumbKey,
          Body: thumbBuffer,
          ContentType: 'image/webp'
        }));

        console.log(`[S3] Imagine demo generată și încărcată: ${demo.key}`);
      } catch (err) {
        console.warn(`[S3] Nu s-a putut genera imaginea demo ${demo.key}:`, err.message);
      }
    }
  }
}

module.exports = {
  s3Client,
  S3_BUCKET,
  S3_PUBLIC_URL,
  ensureBucketExists,
  valideazaImagineBuffer,
  uploadImageWithThumbnail,
  buildPublicUrl
};
