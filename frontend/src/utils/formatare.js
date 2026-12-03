/** Formatează numărul de comenzi cu acord gramatical corect în limba română. */
export function formateazaNumarComenzi(nr, sufixSingular = '', sufixPlural = '') {
  const count = Number(nr || 0);
  const baza = count === 1 ? '1 comandă' : `${count} comenzi`;
  const sufix = count === 1 ? sufixSingular : sufixPlural;
  return sufix ? `${baza} ${sufix}` : baza;
}

/** Determină rolul utilizatorului asociat unei rezervări pentru a ascunde badge-ul de client la personal intern. */
export function obtineRolClient(rez) {
  if (!rez) return 'client';
  if (rez.client_rol) return rez.client_rol;
  return (rez.client_email || '').trim().toLowerCase().endsWith('@rentcam.ro')
    ? 'operator'
    : 'client';
}

/** Convertește orice URL intern MinIO (localhost:9000 / minio:9000) în cale relativă /rentcam-media/... */
export function normalizeazaUrlImagine(url) {
  if (!url || typeof url !== 'string') return url;
  return url
    .replace(/^https?:\/\/(localhost|127\.0\.0\.1|minio):9000\/rentcam-media\//i, '/rentcam-media/')
    .replace(/^https?:\/\/(localhost|127\.0\.0\.1|minio):9000\//i, '/rentcam-media/');
}
