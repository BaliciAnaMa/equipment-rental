// frontend/src/api/client.js
// Client API centralizat pentru comunicarea cu backend-ul Express

import { normalizeazaUrlImagine } from '../utils/formatare';

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';

function normalizeazaMediaInObiect(val) {
  if (typeof val === 'string') {
    return normalizeazaUrlImagine(val);
  }
  if (Array.isArray(val)) {
    return val.map(normalizeazaMediaInObiect);
  }
  if (val && typeof val === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(val)) {
      out[k] = normalizeazaMediaInObiect(v);
    }
    return out;
  }
  return val;
}
const CHEIE_STORAGE_TOKEN = 'rentcam_jwt_token';
const CHEIE_STORAGE_UTILIZATOR = 'rentcam_utilizator_curent';

// Obține tokenul stocat
export function obtineToken() {
  return localStorage.getItem(CHEIE_STORAGE_TOKEN);
}

// Salvează tokenul JWT
export function seteazaToken(token) {
  if (token) {
    localStorage.setItem(CHEIE_STORAGE_TOKEN, token);
  } else {
    localStorage.removeItem(CHEIE_STORAGE_TOKEN);
  }
}

// Funcție generică pentru apeluri HTTP către backend
export async function cerereApi(endpoint, optiuni = {}) {
  const url = `${API_BASE_URL}${endpoint}`;
  const token = obtineToken();

  const headers = {
    'Content-Type': 'application/json',
    ...(optiuni.headers || {})
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const raspuns = await fetch(url, {
    ...optiuni,
    headers
  });

  const date = await raspuns.json().catch(() => ({}));

  if (!raspuns.ok) {
    const mesajEroare = date.mesaj || `Eroare HTTP ${raspuns.status}`;
    const eroare = new Error(mesajEroare);
    eroare.status = raspuns.status;
    eroare.date = date;
    throw eroare;
  }

  return normalizeazaMediaInObiect(date);
}

// Servicii API: Autentificare
export const authApi = {
  async register(dateCont) {
    const res = await cerereApi('/auth/register', {
      method: 'POST',
      body: JSON.stringify(dateCont)
    });
    if (res.token) {
      seteazaToken(res.token);
    }
    return res;
  },

  async login(email, parola) {
    const res = await cerereApi('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, parola })
    });
    if (res.token) {
      seteazaToken(res.token);
    }
    return res;
  },

  async me() {
    return await cerereApi('/auth/me');
  },

  async forgotPassword(email) {
    return await cerereApi('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email })
    });
  },

  async resetPassword(token, parolaNoua) {
    return await cerereApi('/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ token, parolaNoua })
    });
  },

  logout() {
    seteazaToken(null);
    localStorage.removeItem(CHEIE_STORAGE_UTILIZATOR);
  }
};

// Servicii API: Echipamente
export const echipamenteApi = {
  async listeaza({ categorie, q } = {}) {
    const params = new URLSearchParams();
    if (categorie && categorie !== 'Toate') params.append('categorie', categorie);
    if (q && q.trim()) params.append('q', q.trim());
    const querystring = params.toString() ? `?${params.toString()}` : '';
    return await cerereApi(`/echipamente${querystring}`);
  },

  async categorii() {
    return await cerereApi('/echipamente/categorii');
  },

  async detalii(id) {
    return await cerereApi(`/echipamente/${id}`);
  },

  async disponibilitateInterval(dataRidicare, dataPredare, ids = []) {
    const params = new URLSearchParams();
    if (dataRidicare) params.append('data_ridicare', dataRidicare);
    if (dataPredare) params.append('data_predare', dataPredare);
    if (Array.isArray(ids) && ids.length > 0) params.append('ids', ids.join(','));
    return await cerereApi(`/echipamente/disponibilitate?${params.toString()}`);
  },

  async actualizeazaStoc(id, { stoc_total, stoc_disponibil, status }) {
    return await cerereApi(`/echipamente/${id}/stoc`, {
      method: 'PATCH',
      body: JSON.stringify({ stoc_total, stoc_disponibil, status })
    });
  }
};

// Servicii API: Rezervări
export const rezervariApi = {
  async mele() {
    return await cerereApi('/rezervari/mele');
  },

  async toate({ status, q } = {}) {
    const params = new URLSearchParams();
    if (status && status !== 'toate') params.append('status', status);
    if (q && q.trim()) params.append('q', q.trim());
    const querystring = params.toString() ? `?${params.toString()}` : '';
    return await cerereApi(`/rezervari/toate${querystring}`);
  },

  async actualizeazaStatus(id, statusNou, observatii) {
    const body = { statusNou };
    if (observatii && typeof observatii === 'string' && observatii.trim()) {
      body.observatii = observatii.trim();
    }
    return await cerereApi(`/rezervari/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify(body)
    });
  },

  async trimite(dateRezervare) {
    return await cerereApi('/rezervari', {
      method: 'POST',
      body: JSON.stringify(dateRezervare)
    });
  },

  async anuleaza(id) {
    return await cerereApi(`/rezervari/${id}/anulare`, {
      method: 'PATCH'
    });
  }
};

// Servicii API: Administrare RentCam (Admin Dashboard)
export const adminApi = {
  async creeazaEchipament(dateEchipament) {
    return await cerereApi('/admin/echipamente', {
      method: 'POST',
      body: JSON.stringify(dateEchipament)
    });
  },

  async actualizeazaEchipament(id, dateEchipament) {
    return await cerereApi(`/admin/echipamente/${id}`, {
      method: 'PUT',
      body: JSON.stringify(dateEchipament)
    });
  },

  async schimbaStatusEchipament(id, status) {
    return await cerereApi(`/admin/echipamente/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status })
    });
  },

  async stergeEchipament(id) {
    return await cerereApi(`/admin/echipamente/${id}`, {
      method: 'DELETE'
    });
  },

  async creeazaCategorie(dateCategorie) {
    return await cerereApi('/admin/categorii', {
      method: 'POST',
      body: JSON.stringify(dateCategorie)
    });
  },

  async listaUtilizatori() {
    return await cerereApi('/admin/utilizatori');
  },

  async schimbaRolUtilizator(id, rol) {
    return await cerereApi(`/admin/utilizatori/${id}/rol`, {
      method: 'PATCH',
      body: JSON.stringify({ rol })
    });
  },

  async revocaOperator(id) {
    return await cerereApi(`/admin/utilizatori/${id}/revoca-operator`, {
      method: "PATCH"
    });
  },

  async stergeUtilizator(id) {
    return await cerereApi(`/admin/utilizatori/${id}`, {
      method: "DELETE"
    });
  },

  async aprobaUtilizator(id) {
    return await cerereApi(`/admin/utilizatori/${id}/aproba`, {
      method: 'PATCH'
    });
  },

  async actualizeazaBlacklist(id, blacklisted, motiv) {
    return await cerereApi(`/admin/utilizatori/${id}/blacklist`, {
      method: 'PATCH',
      body: JSON.stringify({ blacklisted, motiv })
    });
  },

  async obtineRapoarte() {
    return await cerereApi('/admin/rapoarte');
  },

  async ruleazaJobIntarzieri() {
    return await cerereApi('/admin/ruleaza-job-intarzieri', {
      method: 'POST'
    });
  },

  async incarcaImagine(file, folder = 'echipamente') {
    const formData = new FormData();
    formData.append('imagine', file);
    if (folder) {
      formData.append('folder', folder);
    }

    const token = obtineToken();
    const headers = {};
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const raspuns = await fetch(`${API_BASE_URL}/admin/upload-imagine`, {
      method: 'POST',
      headers,
      body: formData
    });

    const date = await raspuns.json().catch(() => ({}));
    if (!raspuns.ok) {
      const eroare = new Error(date.mesaj || `Eroare încărcare imagine HTTP ${raspuns.status}`);
      eroare.status = raspuns.status;
      eroare.date = date;
      throw eroare;
    }

    return date;
  }
};

// Servicii API: Ghișeu Operator
export const operatorApi = {
  async incarcaPozaDauna(file) {
    const formData = new FormData();
    formData.append('imagine', file);

    const token = obtineToken();
    const headers = {};
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const raspuns = await fetch(`${API_BASE_URL}/operator/upload-dauna`, {
      method: 'POST',
      headers,
      body: formData
    });

    const date = await raspuns.json().catch(() => ({}));
    if (!raspuns.ok) {
      const eroare = new Error(date.mesaj || `Eroare încărcare imagine daună HTTP ${raspuns.status}`);
      eroare.status = raspuns.status;
      eroare.date = date;
      throw eroare;
    }

    return date;
  },

  async listaUnitati({ echipamentId, status } = {}) {
    const params = new URLSearchParams();
    if (echipamentId) params.append('echipamentId', echipamentId);
    if (status && status !== 'toate') params.append('status', status);
    const qs = params.toString() ? `?${params.toString()}` : '';
    return await cerereApi(`/operator/unitati${qs}`);
  },

  async predareRezervare(id, { unitatiSelectate, observatiiPredare } = {}) {
    return await cerereApi(`/operator/rezervari/${id}/predare`, {
      method: 'POST',
      body: JSON.stringify({ unitatiSelectate, observatiiPredare })
    });
  },

  async returPartial(id, dateRetur) {
    return await cerereApi(`/operator/rezervari/${id}/retur-partial`, {
      method: 'POST',
      body: JSON.stringify(dateRetur)
    });
  },

  async listaRapoarteDauna() {
    return await cerereApi('/operator/rapoarte-dauna');
  }
};
