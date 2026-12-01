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
