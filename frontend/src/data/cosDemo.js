// frontend/src/data/cosDemo.js — Gestiunea coșului de echipamente în localStorage

const CHEIE_STORAGE_COS = 'rentcam_cos_produse'
export const NUME_EVENIMENT_COS = 'cosActualizat'

// Citește lista de articole din coș
export function citesteCos() {
  try {
    const dateSalvate = localStorage.getItem(CHEIE_STORAGE_COS)
    return dateSalvate ? JSON.parse(dateSalvate) : []
  } catch (eroare) {
    console.error('Eroare la citirea coșului din localStorage:', eroare)
    return []
  }
}

// Salvează lista curată în localStorage și emite evenimentul standard
export function salveazaCos(articole) {
  try {
    const listaCurata = Array.isArray(articole) ? articole : []
    localStorage.setItem(CHEIE_STORAGE_COS, JSON.stringify(listaCurata))
    window.dispatchEvent(new Event(NUME_EVENIMENT_COS))
  } catch (eroare) {
    console.error('Eroare la salvarea coșului în localStorage:', eroare)
  }
}

// Numărul total de unități din coș
export function numarProduseCos() {
  const cos = citesteCos()
  return cos.reduce((total, articol) => total + (articol.cantitate || 1), 0)
}

// Calculează prețul unitar în funcție de palierul tarifar
export function calculeazaPretUnitar(articol) {
  switch (articol.tipTarif) {
    case 'Weekend -25%':
      return articol.pretWeekend
    case '7 Zile':
      return articol.pretSaptamana
    case '1 Zi':
    default:
      return articol.pretZi
  }
}

// Numărul total de unități din coș pentru un anumit echipament (indiferent de tariful ales)
export function cantitateInCosPentruEchipament(echipamentId) {
  const cos = citesteCos()
  return cos
    .filter(item => String(item.id) === String(echipamentId))
    .reduce((total, item) => total + (Number(item.cantitate) || 1), 0)
}

// Adaugă un echipament în coș respectând strict stocul disponibil real
export function adaugaInCos(echipament, tipTarif = '1 Zi', cantitateDeAdaugat = 1) {
  const cos = citesteCos()
  const stocDisponibil = Math.max(
    0,
    Number(echipament.disponibile ?? echipament.stoc_disponibil ?? 0)
  )
  const cantitateInCos = cos
    .filter(item => String(item.id) === String(echipament.id))
    .reduce((total, item) => total + (Number(item.cantitate) || 1), 0)

  if (
    stocDisponibil <= 0 ||
    cantitateInCos >= stocDisponibil ||
    cantitateInCos + cantitateDeAdaugat > stocDisponibil
  ) {
    return {
      ok: false,
      cos,
      stocDisponibil,
      cantitateInCos
    }
  }

  const indexExistent = cos.findIndex(
    item => String(item.id) === String(echipament.id) && item.tipTarif === tipTarif
  )

  if (indexExistent >= 0) {
    cos[indexExistent].cantitate = (Number(cos[indexExistent].cantitate) || 1) + cantitateDeAdaugat
    cos[indexExistent].disponibile = stocDisponibil
    if (echipament.stoc_total !== undefined) {
      cos[indexExistent].stoc_total = Number(echipament.stoc_total)
    }
  } else {
    cos.push({
      id: echipament.id,
      nume: echipament.nume,
      categorie: echipament.categorie,
      montura: echipament.montura,
      pretZi: echipament.pretZi,
      pretWeekend: echipament.pretWeekend,
      pretSaptamana: echipament.pretSaptamana,
      garantie: echipament.garantie,
      imagine_url: echipament.imagine_url || null,
      disponibile: stocDisponibil,
      stoc_total: Number(echipament.stoc_total ?? stocDisponibil),
      tipTarif: tipTarif,
      cantitate: cantitateDeAdaugat
    })
  }

  salveazaCos(cos)
  return {
    ok: true,
    cos,
    stocDisponibil,
    cantitateInCos: cantitateInCos + cantitateDeAdaugat
  }
}

// Modifică cantitatea unui produs (dacă e <= 0, îl elimină complet; dacă depășește stocMaxim, blochează)
export function actualizeazaCantitate(echipamentId, tipTarif, nouaCantitate, stocMaxim) {
  let cos = citesteCos()

  if (nouaCantitate <= 0) {
    cos = cos.filter(
      item => !(String(item.id) === String(echipamentId) && item.tipTarif === tipTarif)
    )
    salveazaCos(cos)
    return { ok: true, cos }
  }

  if (stocMaxim !== undefined && stocMaxim !== null) {
    const maxim = Math.max(0, Number(stocMaxim))
    const alteTarifeCantitate = cos
      .filter(
        item => String(item.id) === String(echipamentId) && item.tipTarif !== tipTarif
      )
      .reduce((total, item) => total + (Number(item.cantitate) || 1), 0)

    if (alteTarifeCantitate + nouaCantitate > maxim) {
      return {
        ok: false,
        cos,
        stocDisponibil: maxim,
        cantitateInCos: alteTarifeCantitate + (Number(cos.find(i => String(i.id) === String(echipamentId) && i.tipTarif === tipTarif)?.cantitate) || 0)
      }
    }
  }

  const index = cos.findIndex(
    item => String(item.id) === String(echipamentId) && item.tipTarif === tipTarif
  )
  if (index >= 0) {
    cos[index].cantitate = nouaCantitate
  }

  salveazaCos(cos)
  return { ok: true, cos }
}

// Șterge complet un articol din coș după id și tarif
export function stergeDinCos(echipamentId, tipTarif) {
  const cos = citesteCos()
  const cosFiltrat = tipTarif
    ? cos.filter(item => !(item.id === echipamentId && item.tipTarif === tipTarif))
    : cos.filter(item => item.id !== echipamentId)

  salveazaCos(cosFiltrat)
  return cosFiltrat
}

// Golește complet coșul
export function golesteCos() {
  salveazaCos([])
}
