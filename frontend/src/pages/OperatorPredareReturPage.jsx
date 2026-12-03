import { arataMesaj } from "../components/dialogHelper.jsx";
import React, { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { rezervariApi, operatorApi } from '../api/client'
import ReputatieBadge from '../components/ReputatieBadge'
import { formateazaNumarComenzi, obtineRolClient } from '../utils/formatare'

// Grila oficială RentCam pentru constatare defecțiuni / accesorii lipsă
const DEFECTE_CONSTATARE = [
  { id: 'cablu_capac_card', label: 'Cablu / capac obiectiv / card memorie lipsă', procent: 10 },
  { id: 'acumulator_incarcator', label: 'Acumulator sau încărcător original lipsă', procent: 20 },
  { id: 'geanta_husa', label: 'Geantă / husă de transport lipsă sau deteriorată', procent: 15 },
  { id: 'zgarieturi_carcasa', label: 'Zgârieturi superficiale carcasă / montură', procent: 15 },
  { id: 'senzor_murdar', label: 'Senzor sau element optic murdar (necesită curățare)', procent: 10 },
  { id: 'lovitura_mecanica', label: 'Lovitură mecanică / piesă fisurată (necesită service)', procent: 40 }
]

export default function OperatorPredareReturPage({ utilizatorCurent }) {
  const navigate = useNavigate()

  // Stare date rezervări
  const [rezervari, setRezervari] = useState([])
  const [seIncarca, setSeIncarca] = useState(true)
  const [eroare, setEroare] = useState('')
  const [mesajSucces, setMesajSucces] = useState('')

  // Tab intern flux ghișeu: 'predare' (Check-out) sau 'retur' (Check-in)
  const [tabActiv, setTabActiv] = useState('predare')

  // Căutare rapidă sus după cod_rezervare sau date client
  const [termenCautare, setTermenCautare] = useState('')

  // State pentru checklist predare (rezervareId -> { actIdentitate: bool, accesorii: bool, garantie: bool })
  const [checklistPredare, setChecklistPredare] = useState({})

  // State pentru retur (rezervareId -> {
  //   stareOpțiune: 'intact' | 'partial' | 'total',
  //   sumaRetinuta: number,
  //   observatii: string,
  //   pozeDauna: array
  // })
  const [stareRetur, setStareRetur] = useState({})

  // Poze de daună încărcate în S3 per rezervare (rezervareId -> [{ url, thumbnailUrl, key }])
  const [pozeIncarcate, setPozeIncarcate] = useState({})
  const [seIncarcaPoza, setSeIncarcaPoza] = useState({})

  // Istoric rapoarte daună din MySQL
  const [rapoarteDauna, setRapoarteDauna] = useState([])
  const [arataIstoricDaune, setArataIstoricDaune] = useState(false)

  // Încărcare rapoarte daună din backend
  const incarcaRapoarteDauna = async () => {
    try {
      const res = await operatorApi.listaRapoarteDauna()
      setRapoarteDauna(res.rapoarte || [])
    } catch (err) {
      console.warn('Nu s-au putut încărca rapoartele de daună:', err.message)
    }
  }

  // Upload poză de daună în S3 cu Magic Bytes și thumbnail WebP
  const handleUploadPozaDauna = async (rezervareId, e) => {
    const file = e.target.files && e.target.files[0]
    if (!file) return

    try {
      setSeIncarcaPoza(prev => ({ ...prev, [rezervareId]: true }))
      const uploadRes = await operatorApi.incarcaPozaDauna(file)
      setPozeIncarcate(prev => {
        const curent = prev[rezervareId] || []
        return {
          ...prev,
          [rezervareId]: [...curent, {
            url: uploadRes.url,
            thumbnailUrl: uploadRes.thumbnailUrl,
            key: uploadRes.key
          }]
        }
      })
    } catch (err) {
      await arataMesaj(`Eroare la încărcarea fotografiei de daună în S3: ${err.message}`)
    } finally {
      setSeIncarcaPoza(prev => ({ ...prev, [rezervareId]: false }))
      // Reset input
      e.target.value = ''
    }
  }

  const handleStergePoza = async (rezervareId, idx) => {
    setPozeIncarcate(prev => {
      const curent = prev[rezervareId] || []
      return {
        ...prev,
        [rezervareId]: curent.filter((_, i) => i !== idx)
      }
    })
  }

  // Procesare ID pentru butoane cu loading
  const [seProceseazaId, setSeProceseazaId] = useState(null)

  // Verificare permisiuni rol operator / admin
  useEffect(() => {
    if (!utilizatorCurent) {
      navigate('/login')
      return
    }
    if (utilizatorCurent.rol !== 'operator' && utilizatorCurent.rol !== 'admin') {
      navigate('/')
    }
  }, [utilizatorCurent, navigate])

  // Încărcare rezervări din backend
  const incarcaDate = async () => {
    try {
      setSeIncarca(true)
      setEroare('')
      const raspuns = await rezervariApi.toate()
      if (raspuns && Array.isArray(raspuns.rezervari)) {
        setRezervari(raspuns.rezervari)
      } else {
        setRezervari([])
      }
    } catch (err) {
      console.error('Eroare la încărcarea rezervărilor pentru predare/retur:', err)
      setEroare(err.message || 'Nu s-au putut încărca rezervările din baza de date.')
    } finally {
      setSeIncarca(false)
    }
  }

  useEffect(() => {
    if (utilizatorCurent && (utilizatorCurent.rol === 'operator' || utilizatorCurent.rol === 'admin')) {
      incarcaDate()
      incarcaRapoarteDauna()
    }
  }, [utilizatorCurent])

  // Toggle verificare predare
  const handleToggleChecklistPredare = async (rezervareId, cheie) => {
    setChecklistPredare((prev) => {
      const curent = prev[rezervareId] || { actIdentitate: false, accesorii: false, garantie: false }
      return {
        ...prev,
        [rezervareId]: {
          ...curent,
          [cheie]: !curent[cheie]
        }
      }
    })
  }

  // Schimbare opțiune stare echipamente la retur ('intact', 'partial', 'total')
  const handleSelectOptiuneStareRetur = async (rezervareId, optiune, totalGarantie) => {
    setStareRetur((prev) => {
      const curent = prev[rezervareId] || {
        stareOptiune: 'intact',
        sumaRetinuta: 0,
        observatii: '',
        defecteBifate: [],
        ajustareManuala: ''
      }

      let nouaSuma = 0
      let observatiiNoi = curent.observatii || ''

      if (optiune === 'total') {
        nouaSuma = Number(totalGarantie) || 0
      } else if (optiune === 'partial') {
        // Dacă există deja defecte bifate, recalculăm pe baza lor, altfel 0
        const bifate = curent.defecteBifate || []
        const procentTotal = Math.min(100, bifate.reduce((acc, id) => {
          const item = DEFECTE_CONSTATARE.find(d => d.id === id)
          return acc + (item ? item.procent : 0)
        }, 0))
        nouaSuma = curent.ajustareManuala !== '' && !isNaN(Number(curent.ajustareManuala))
          ? Number(curent.ajustareManuala)
          : Math.min(Number(totalGarantie) || 0, Math.round(((Number(totalGarantie) || 0) * procentTotal) / 100))
      } else {
        nouaSuma = 0
      }

      return {
        ...prev,
        [rezervareId]: {
          ...curent,
          stareOptiune: optiune,
          sumaRetinuta: nouaSuma,
          observatii: observatiiNoi
        }
      }
    })
  }

  // Toggle defect în grila de constatare
  const handleToggleDefectConstatare = async (rezervareId, defectId, totalGarantie) => {
    setStareRetur((prev) => {
      const curent = prev[rezervareId] || {
        stareOptiune: 'partial',
        sumaRetinuta: 0,
        observatii: '',
        defecteBifate: [],
        ajustareManuala: ''
      }

      const vechiBifate = curent.defecteBifate || []
      const dejaBifat = vechiBifate.includes(defectId)
      const noiBifate = dejaBifat
        ? vechiBifate.filter((id) => id !== defectId)
        : [...vechiBifate, defectId]

      // Calcul procent cumulat plafonat la 100%
      const procentCumulat = Math.min(100, noiBifate.reduce((acc, id) => {
        const item = DEFECTE_CONSTATARE.find((d) => d.id === id)
        return acc + (item ? item.procent : 0)
      }, 0))

      const totGarantie = Number(totalGarantie) || 0
      const sumaCalculataAutomat = Math.min(totGarantie, Math.round((totGarantie * procentCumulat) / 100))
      const sumaFinala = curent.ajustareManuala !== '' && !isNaN(Number(curent.ajustareManuala))
        ? Number(curent.ajustareManuala)
        : sumaCalculataAutomat

      // Generare listă de defecte pentru câmpul de observații
      const numeDefecte = noiBifate.map((id) => {
        const item = DEFECTE_CONSTATARE.find((d) => d.id === id)
        return item ? `${item.label} (${item.procent}%)` : id
      })

      // Păstrăm eventualele detalii suplimentare introduse manual de operator
      let detaliiManuale = ''
      if (curent.observatii) {
        const indexSep = curent.observatii.indexOf(' | Detalii: ')
        if (indexSep !== -1) {
          detaliiManuale = curent.observatii.substring(indexSep + 12)
        } else if (!curent.observatii.startsWith('Defecțiuni constatate: ')) {
          detaliiManuale = curent.observatii
        }
      }

      let textObservatiiNou = ''
      if (numeDefecte.length > 0) {
        textObservatiiNou = `Defecțiuni constatate: ${numeDefecte.join('; ')}`
        if (detaliiManuale && detaliiManuale.trim()) {
          textObservatiiNou += ` | Detalii: ${detaliiManuale.trim()}`
        }
      } else if (detaliiManuale && detaliiManuale.trim()) {
        textObservatiiNou = detaliiManuale.trim()
      }

      return {
        ...prev,
        [rezervareId]: {
          ...curent,
          defecteBifate: noiBifate,
          sumaRetinuta: sumaFinala,
          observatii: textObservatiiNou
        }
      }
    })
  }

  // Schimbare ajustare manuală sumă
  const handleAjustareManualaSuma = async (rezervareId, valoare, totalGarantie) => {
    const totGarantie = Number(totalGarantie) || 0
    let numVal = valoare === '' ? '' : Number(valoare)
    if (typeof numVal === 'number' && !isNaN(numVal)) {
      if (numVal < 0) numVal = 0
      if (numVal > totGarantie) numVal = totGarantie
    }

    setStareRetur((prev) => {
      const curent = prev[rezervareId] || {
        stareOptiune: 'partial',
        sumaRetinuta: 0,
        observatii: '',
        defecteBifate: [],
        ajustareManuala: ''
      }

      let sumaDeSalvat = numVal
      if (numVal === '') {
        // Dacă șterge valoarea manuală, revenim la calculul automat din checkbox-uri
        const bifate = curent.defecteBifate || []
        const procentTotal = Math.min(100, bifate.reduce((acc, id) => {
          const item = DEFECTE_CONSTATARE.find((d) => d.id === id)
          return acc + (item ? item.procent : 0)
        }, 0))
        sumaDeSalvat = Math.min(totGarantie, Math.round((totGarantie * procentTotal) / 100))
      }

      return {
        ...prev,
        [rezervareId]: {
          ...curent,
          ajustareManuala: numVal,
          sumaRetinuta: sumaDeSalvat
        }
      }
    })
  }

  // Modificare observații retur
  const handleChangeObservatiiRetur = async (rezervareId, val) => {
    setStareRetur((prev) => {
      const curent = prev[rezervareId] || {
        stareOptiune: 'intact',
        sumaRetinuta: 0,
        observatii: ''
      }
      return {
        ...prev,
        [rezervareId]: {
          ...curent,
          observatii: val
        }
      }
    })
  }

  // Acțiune: Confirmare Predare Echipamente (alocare tranzacțională în backend)
  const handleConfirmaPredarea = async (rezervare) => {
    const checks = checklistPredare[rezervare.id] || { actIdentitate: false, accesorii: false, garantie: false }
    const toateBifate = checks.actIdentitate && checks.accesorii && checks.garantie

    if (!toateBifate) return

    try {
      setSeProceseazaId(rezervare.id)
      await operatorApi.predareRezervare(rezervare.id, {
        observatiiPredare: 'Checklist predare complet: Identitate verificată, accesorii inspectate, garanție confirmată.'
      })
      setMesajSucces(`Succes: Echipamentele pentru rezervarea ${rezervare.cod_rezervare} au fost alocate și predate clientului (Status: 'predata').`)
      await incarcaDate()
      setTimeout(() => setMesajSucces(''), 4500)
    } catch (err) {
      await arataMesaj(`Eroare la confirmarea predării: ${err.message}`)
    } finally {
      setSeProceseazaId(null)
    }
  }

  // Acțiune: Confirmare Retur & Procesare Garanție (status: 'predata' -> 'returnata')
  const handleConfirmaReturul = async (rezervare) => {
    const dateRetur = stareRetur[rezervare.id] || {
      stareOptiune: 'intact',
      sumaRetinuta: 0,
      observatii: ''
    }

    const { stareOptiune, sumaRetinuta, observatii } = dateRetur
    const totalGarantie = Number(rezervare.total_garantie) || 0

    // Validare stare opțiuni & sume
    let sumaFinalaRetinuta = 0
    if (stareOptiune === 'total') {
      sumaFinalaRetinuta = totalGarantie
      if (!observatii || !observatii.trim()) {
        await arataMesaj('Completează obligatoriu motivul avariei majore / pieselor nereturnate în câmpul de observații.')
        return
      }
    } else if (stareOptiune === 'partial') {
      const valNum = Number(sumaRetinuta)
      if (isNaN(valNum) || valNum <= 0 || valNum > totalGarantie) {
        await arataMesaj(`Suma reținută trebuie să fie un număr valid între 1 și ${totalGarantie} lei.`)
        return
      }
      sumaFinalaRetinuta = valNum
      if (!observatii || !observatii.trim()) {
        await arataMesaj('Completează obligatoriu piesele lipsă sau avariile în câmpul de observații.')
        return
      }
    } else {
      sumaFinalaRetinuta = 0
    }

    const sumaRestituita = Math.max(0, totalGarantie - sumaFinalaRetinuta)
    const pozeAferente = (pozeIncarcate[rezervare.id] || []).map(p => p.url)

    // Compunere notă de retur automată pentru salvare în backend
    let notaRetur = ''
    if (stareOptiune === 'intact') {
      notaRetur = `[RETUR GHIȘEU: Stare intactă | Garanție restituită: ${sumaRestituita} lei${observatii && observatii.trim() ? ` | Note: ${observatii.trim()}` : ''}]`
    } else if (stareOptiune === 'partial') {
      notaRetur = `[RETUR GHIȘEU: Accesorii lipsă/daune | Reținut: ${sumaFinalaRetinuta} lei | Restituit: ${sumaRestituita} lei | Motivație: ${observatii.trim()}]`
    } else {
      notaRetur = `[RETUR GHIȘEU: Avarii majore/nereturnat | Reținut integral: ${sumaFinalaRetinuta} lei | Restituit: 0 lei | Motivație: ${observatii.trim()}]`
    }

    try {
      setSeProceseazaId(rezervare.id)
      await rezervariApi.actualizeazaStatus(rezervare.id, 'returnata', notaRetur)
      setMesajSucces(`Succes: Returul rezervării ${rezervare.cod_rezervare} a fost confirmat! Garanție restituită: ${sumaRestituita} lei.`)
      await incarcaDate()
      await incarcaRapoarteDauna()
      setTimeout(() => setMesajSucces(''), 4500)
    } catch (err) {
      await arataMesaj(`Eroare la confirmarea returului: ${err.message}`)
    } finally {
      setSeProceseazaId(null)
    }
  }

  // Formatare date calendaristice
  const formateazaData = async (valoareData) => {
    if (!valoareData) return '-'
    const d = new Date(valoareData)
    return d.toLocaleDateString('ro-RO', { day: '2-digit', month: '2-digit', year: 'numeric' })
  }

  // Filtrare rezervări după căutare
  const filtreazaDupaTermen = async (lista) => {
    const q = termenCautare.trim().toLowerCase()
    if (!q) return lista
    return lista.filter((r) => {
      const cod = (r.cod_rezervare || '').toLowerCase()
      const numeClient = (r.client_nume || '').toLowerCase()
      const telefonClient = (r.client_telefon || '').toLowerCase()
      const emailClient = (r.client_email || '').toLowerCase()
      const companie = (r.client_companie || '').toLowerCase()
      return (
        cod.includes(q) ||
        numeClient.includes(q) ||
        telefonClient.includes(q) ||
        emailClient.includes(q) ||
        companie.includes(q)
      )
    })
  }

  // Liste separate conform cerințelor de flux
  const rezervariPredareBrut = rezervari.filter((r) => r.status === 'confirmata')
  const rezervariReturBrut = rezervari.filter((r) => r.status === 'predata')

  const rezervariPredare = filtreazaDupaTermen(rezervariPredareBrut)
  const rezervariRetur = filtreazaDupaTermen(rezervariReturBrut)

  return (
    <div style={styles.page}>
      {/* 1. Header panou & sub-navigație ghișeu cu cele 3 tab-uri */}
      <div style={styles.headerCard}>
        <div style={styles.headerMain}>
          <div>
            <div style={styles.headerOverline}>
              <span>RENTAL DESK OPERATIONS</span>
              <span style={styles.headerDot}>•</span>
              <span style={styles.roleTag}>ROL: {utilizatorCurent?.rol?.toUpperCase() || 'OPERATOR'}</span>
            </div>
            <h1 style={styles.headerTitle}>Predare & Retur la Ghișeu</h1>
            <p style={styles.headerSubtitle}>
              Flux operațional rapid la tejghea: verificări fizice de predare (Check-out) și recepție echipamente cu evaluare garanție la retur (Check-in).
            </p>
          </div>

          <button onClick={incarcaDate} style={styles.refreshBtn} title="Reîmprospătează datele">
            <span style={styles.refreshIcon}>🔄</span>
            <span>Actualizează</span>
          </button>
        </div>

        {/* Sub-navigație superioară între paginile de operator (Progresie cromatică caldă) */}
        <div style={styles.subnavContainer}>
          <button
            onClick={() => navigate('/operator')}
            style={{ ...styles.subnavTab, ...styles.subnavTab1Inactive }}
            title="Navighează la Pagina 1: Rezervări & Validare"
          >
            <span style={{ ...styles.tabStepNumber, backgroundColor: '#FFE4E6', color: '#E11D48' }}>1</span>
            <span>1. Rezervări & Validare</span>
          </button>
          <button
            style={{ ...styles.subnavTab, ...styles.subnavTab2Active }}
            title="Pagina curentă: Predare & Retur Ghișeu"
          >
            <span style={{ ...styles.tabStepNumber, backgroundColor: '#EA580C', color: '#FFFFFF' }}>2</span>
            <span>2. Predare & Retur Ghișeu</span>
          </button>
          <button
            onClick={() => navigate('/operator/stocuri')}
            style={{ ...styles.subnavTab, ...styles.subnavTab3Inactive }}
            title="Navighează la Pagina 3: Gestiune Stocuri & Serii"
          >
            <span style={{ ...styles.tabStepNumber, backgroundColor: '#FEF3C7', color: '#D97706' }}>3</span>
            <span>3. Gestiune Stocuri & Serii</span>
          </button>
        </div>
      </div>

      {mesajSucces && (
        <div style={styles.successBanner}>
          <span style={styles.bannerIcon}>✅</span>
          <span>{mesajSucces}</span>
        </div>
      )}

      {eroare && (
        <div style={styles.errorBanner}>
          <span style={styles.bannerIcon}>⚠️</span>
          <span>{eroare}</span>
        </div>
      )}

      {/* 2. Bară de Căutare Rapidă Sus & Comutator Tab-uri Flux Ghișeu */}
      <div style={styles.toolbarCard}>
        <div style={styles.searchWrapper}>
          <span style={styles.searchIcon}>🔍</span>
          <input
            type="text"
            placeholder="Căutare rapidă la ghișeu după cod rezervare (ex: RC-2026-...), nume, telefon sau email client..."
            value={termenCautare}
            onChange={(e) => setTermenCautare(e.target.value)}
            style={styles.searchInput}
          />
          {termenCautare && (
            <button
              onClick={() => setTermenCautare('')}
              style={styles.clearSearchBtn}
              title="Șterge căutarea"
            >
              ✕
            </button>
          )}
        </div>

        <div style={styles.deskTabsWrapper}>
          <button
            onClick={() => setTabActiv('predare')}
            style={{
              ...styles.deskTabBtn,
              ...(tabActiv === 'predare' ? styles.deskTabBtnActivePredare : {})
            }}
          >
            <span style={styles.deskTabIcon}>📦</span>
            <div style={styles.deskTabContent}>
              <div style={styles.deskTabTitle}>
                1. Pregătite de Predare (Check-out)
              </div>
              <div style={styles.deskTabSub}>
                Status <strong>confirmata</strong> ({formateazaNumarComenzi(rezervariPredare.length)})
              </div>
            </div>
            <span style={styles.deskBadgePredare}>{rezervariPredare.length}</span>
          </button>

          <button
            onClick={() => setTabActiv('retur')}
            style={{
              ...styles.deskTabBtn,
              ...(tabActiv === 'retur' ? styles.deskTabBtnActiveRetur : {})
            }}
          >
            <span style={styles.deskTabIcon}>🔄</span>
            <div style={styles.deskTabContent}>
              <div style={styles.deskTabTitle}>
                2. În Teren / Așteptate la Retur (Check-in)
              </div>
              <div style={styles.deskTabSub}>
                Status <strong>predata</strong> ({rezervariRetur.length === 1 ? '1 activă' : `${rezervariRetur.length} active`})
              </div>
            </div>
            <span style={styles.deskBadgeRetur}>{rezervariRetur.length}</span>
          </button>

          <button
            onClick={() => setTabActiv('daune')}
            style={{
              ...styles.deskTabBtn,
              ...(tabActiv === 'daune' ? { ...styles.deskTabBtnActiveRetur, backgroundColor: '#FEF2F2', borderColor: '#FECACA' } : {})
            }}
          >
            <span style={styles.deskTabIcon}>📋</span>
            <div style={styles.deskTabContent}>
              <div style={styles.deskTabTitle}>
                3. Istoric Rapoarte Daună & Poze S3
              </div>
              <div style={styles.deskTabSub}>
                Constatări înregistrate ({rapoarteDauna.length} rapoarte)
              </div>
            </div>
            <span style={{ ...styles.deskBadgeRetur, backgroundColor: '#EF4444' }}>{rapoarteDauna.length}</span>
          </button>
        </div>
      </div>

      {/* 3. Conținut Operațional */}
      {seIncarca ? (
        <div style={styles.loadingContainer}>
          <div style={styles.spinner}></div>
          <p style={styles.loadingText}>Se încarcă rezervările de la ghișeu...</p>
        </div>
      ) : tabActiv === 'predare' ? (
        /* ================= SECȚIUNEA 1: PREDARE (CHECK-OUT) ================= */
        <div style={styles.sectionContainer}>
          <div style={styles.sectionHeaderBanner}>
            <div>
              <h2 style={styles.sectionTitle}>
                📦 Pregătite de Predare la Ghișeu (Check-out)
              </h2>
              <p style={styles.sectionSubtitle}>
                Rezervări aprobate cu status <code>confirmata</code>. Bifează toate verificările obligatorii de mai jos pentru a debloca predarea.
              </p>
            </div>
            <div style={styles.sectionCounterBadge}>
              {formateazaNumarComenzi(rezervariPredare.length, 'gata', 'gata')}
            </div>
          </div>

          {rezervariPredare.length === 0 ? (
            <div style={styles.emptyState}>
              <div style={styles.emptyIcon}>🎉</div>
              <div style={styles.emptyTitle}>Nu există comenzi de predat în acest moment</div>
              <div style={styles.emptyText}>
                {termenCautare
                  ? `Nu a fost găsită nicio rezervare confirmată pentru căutarea "${termenCautare}".`
                  : 'Toate rezervările confirmate au fost deja predate sau nu există comenzi în așteptare de check-out.'}
              </div>
            </div>
          ) : (
            <div style={styles.cardsGrid}>
              {rezervariPredare.map((r) => {
                const checks = checklistPredare[r.id] || {
                  actIdentitate: false,
                  accesorii: false,
                  garantie: false
                }
                const bifateCount = (checks.actIdentitate ? 1 : 0) + (checks.accesorii ? 1 : 0) + (checks.garantie ? 1 : 0)
                const esteComplet = bifateCount === 3
                const seProceseaza = seProceseazaId === r.id

                return (
                  <div key={r.id} style={styles.deskCard}>
                    {/* Header Card */}
                    <div style={styles.cardTopHeader}>
                      <div style={styles.cardCodBadge}>
                        <span style={styles.cardCodText}>{r.cod_rezervare}</span>
                        <span style={styles.statusPillConfirmata}>Confirmată</span>
                      </div>
                      <div style={styles.cardDates}>
                        <span>Ridicare: <strong>{formateazaData(r.data_ridicare)}</strong></span>
                        <span style={styles.dateSeparator}>➜</span>
                        <span>Retur: <strong>{formateazaData(r.data_predare)}</strong></span>
                      </div>
                    </div>

                    {/* Detalii Client */}
                    <div style={styles.clientSection}>
                      <div style={styles.clientAvatar}>
                        {(r.client_nume || 'C')[0]?.toUpperCase()}
                      </div>
                      <div style={styles.clientInfo}>
                        <div style={{ ...styles.clientNume, display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                          <span>{r.client_nume || 'Client Necunoscut'}</span>
                          <ReputatieBadge
                            reputatie={r.reputatie || 'nou'}
                            motivBlacklist={r.motiv_blacklist}
                            rol={obtineRolClient(r)}
                            compact
                          />
                          {r.client_companie && (
                            <span style={styles.clientCompanie}> • {r.client_companie}</span>
                          )}
                        </div>
                        {obtineRolClient(r) === 'client' && r.reputatie === 'blacklist' && r.motiv_blacklist && (
                          <div style={{ fontSize: '11px', color: '#B91C1C', fontWeight: '700', marginTop: '2px' }}>
                            ⚠️ {r.motiv_blacklist}
                          </div>
                        )}
                        <div style={styles.clientContacts}>
                          {r.client_telefon && (
                            <span style={styles.contactItem}>📞 {r.client_telefon}</span>
                          )}
                          {r.client_email && (
                            <span style={styles.contactItem}>✉️ {r.client_email}</span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Echipamente din kit */}
                    <div style={styles.itemsSection}>
                      <div style={styles.itemsHeaderTitle}>Echipamente de înmânat ({r.articole ? r.articole.length : 0} articole):</div>
                      <div style={styles.itemsList}>
                        {r.articole && r.articole.map((art, idx) => (
                          <div key={idx} style={styles.itemRow}>
                            <span style={styles.itemBullet}>•</span>
                            <span style={styles.itemQty}>{art.cantitate}x</span>
                            <span style={styles.itemName}>{art.echipament_nume}</span>
                            <span style={styles.itemCode}>({art.cod_echipament})</span>
                            <span style={styles.itemTarifTag}>
                              {art.tip_tarif === 'weekend' ? 'Tarif Weekend' : art.tip_tarif === '7_zile' ? 'Tarif 7 Zile' : 'Tarif 1 Zi'}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Sume Financiare */}
                    <div style={styles.totalsBox}>
                      <div style={styles.totalItem}>
                        <span style={styles.totalLabel}>Total Chirie:</span>
                        <span style={styles.totalChirieVal}>{r.total_chirie} lei</span>
                      </div>
                      <div style={styles.totalItem}>
                        <span style={styles.totalLabel}>Garanție de încasat/blocat:</span>
                        <span style={styles.totalGarantieVal}>{r.total_garantie} lei</span>
                      </div>
                    </div>

                    {/* Checklist Redesigned la Ghișeu (Click-to-Toggle Cards) */}
                    <div style={styles.checklistCard}>
                      <div style={styles.checklistHeader}>
                        <div style={styles.checklistHeaderLeft}>
                          <span style={styles.checklistHeaderIcon}>📋</span>
                          <span style={styles.checklistHeaderTitle}>Checklist Verificare Predare</span>
                        </div>
                        <div style={styles.checklistProgressBadge}>
                          {bifateCount} / 3 verificări completate
                        </div>
                      </div>

                      {/* Bară de progres */}
                      <div style={styles.progressBarTrack}>
                        <div
                          style={{
                            ...styles.progressBarFill,
                            width: `${(bifateCount / 3) * 100}%`,
                            backgroundColor: esteComplet ? '#16A34A' : '#F59E0B'
                          }}
                        />
                      </div>

                      <div style={styles.checklistItemsList}>
                        {/* 1. Act identitate */}
                        <div
                          onClick={() => handleToggleChecklistPredare(r.id, 'actIdentitate')}
                          style={{
                            ...styles.checkToggleCard,
                            ...(checks.actIdentitate ? styles.checkToggleCardActive : {})
                          }}
                        >
                          <div style={{
                            ...styles.checkIconBox,
                            ...(checks.actIdentitate ? styles.checkIconBoxActive : {})
                          }}>
                            {checks.actIdentitate ? '✓' : ''}
                          </div>
                          <div style={styles.checkCardContent}>
                            <div style={styles.checkCardTitle}>Act de identitate verificat</div>
                            <div style={styles.checkCardDesc}>Buletin de identitate client sau delegație & CUI companie</div>
                          </div>
                          <div style={{
                            ...styles.checkStatusTag,
                            ...(checks.actIdentitate ? styles.checkStatusTagActive : {})
                          }}>
                            {checks.actIdentitate ? 'Verificat' : 'De verificat'}
                          </div>
                        </div>

                        {/* 2. Accesorii & componente */}
                        <div
                          onClick={() => handleToggleChecklistPredare(r.id, 'accesorii')}
                          style={{
                            ...styles.checkToggleCard,
                            ...(checks.accesorii ? styles.checkToggleCardActive : {})
                          }}
                        >
                          <div style={{
                            ...styles.checkIconBox,
                            ...(checks.accesorii ? styles.checkIconBoxActive : {})
                          }}>
                            {checks.accesorii ? '✓' : ''}
                          </div>
                          <div style={styles.checkCardContent}>
                            <div style={styles.checkCardTitle}>Kit complet & baterii verificate</div>
                            <div style={styles.checkCardDesc}>Echipamente, cabluri, acumulatori încărcați și carcase prezente</div>
                          </div>
                          <div style={{
                            ...styles.checkStatusTag,
                            ...(checks.accesorii ? styles.checkStatusTagActive : {})
                          }}>
                            {checks.accesorii ? 'Verificat' : 'De verificat'}
                          </div>
                        </div>

                        {/* 3. Garanție încasată */}
                        <div
                          onClick={() => handleToggleChecklistPredare(r.id, 'garantie')}
                          style={{
                            ...styles.checkToggleCard,
                            ...(checks.garantie ? styles.checkToggleCardActive : {})
                          }}
                        >
                          <div style={{
                            ...styles.checkIconBox,
                            ...(checks.garantie ? styles.checkIconBoxActive : {})
                          }}>
                            {checks.garantie ? '✓' : ''}
                          </div>
                          <div style={styles.checkCardContent}>
                            <div style={styles.checkCardTitle}>
                              Garanție blocată / încasată ({r.total_garantie} lei)
                            </div>
                            <div style={styles.checkCardDesc}>Preautorizare card bancar sau încasare cash confirmată</div>
                          </div>
                          <div style={{
                            ...styles.checkStatusTag,
                            ...(checks.garantie ? styles.checkStatusTagActive : {})
                          }}>
                            {checks.garantie ? 'Verificat' : 'De verificat'}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Buton Principal Predare (Strict disabled dacă nu este complet) */}
                    <div style={styles.cardActions}>
                      <button
                        onClick={() => handleConfirmaPredarea(r)}
                        disabled={!esteComplet || seProceseaza}
                        style={{
                          ...styles.btnPredare,
                          ...((!esteComplet || seProceseaza) ? styles.btnDisabled : {})
                        }}
                      >
                        {seProceseaza ? (
                          <span>Se procesează...</span>
                        ) : (
                          <>
                            <span style={styles.btnIcon}>🤝</span>
                            <span>Confirmă Predarea Echipamentelor</span>
                          </>
                        )}
                      </button>

                      {!esteComplet && (
                        <div style={styles.hintNotice}>
                          🔒 Completează toate cele 3 verificări de mai sus ({3 - bifateCount} rămase) pentru a debloca predarea.
                        </div>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      ) : tabActiv === 'retur' ? (
        /* ================= SECȚIUNEA 2: RETUR (CHECK-IN) ================= */
        <div style={styles.sectionContainer}>
          <div style={styles.sectionHeaderBannerRetur}>
            <div>
              <h2 style={styles.sectionTitle}>
                🔄 Active la Client / Așteptate la Retur (Check-in)
              </h2>
              <p style={styles.sectionSubtitle}>
                Echipamente aflate în teren cu status <code>predata</code>. Evaluează starea returului ca unic pas de decizie și calculează garanția de restituit.
              </p>
            </div>
            <div style={styles.sectionCounterBadgeRetur}>
              {formateazaNumarComenzi(rezervariRetur.length, 'activă', 'active')}
            </div>
          </div>

          {rezervariRetur.length === 0 ? (
            <div style={styles.emptyState}>
              <div style={styles.emptyIcon}>📷</div>
              <div style={styles.emptyTitle}>Nu există comenzi active la clienți în acest moment</div>
              <div style={styles.emptyText}>
                {termenCautare
                  ? `Nu a fost găsită nicio rezervare activă/predată pentru căutarea "${termenCautare}".`
                  : 'Toate echipamentele au fost returnate în stoc sau nu există închirieri în derulare.'}
              </div>
            </div>
          ) : (
            <div style={styles.cardsGrid}>
              {rezervariRetur.map((r) => {
                const curentRetur = stareRetur[r.id] || {
                  stareOptiune: 'intact',
                  sumaRetinuta: 0,
                  observatii: '',
                  defecteBifate: [],
                  ajustareManuala: ''
                }

                const { stareOptiune, sumaRetinuta, observatii, defecteBifate = [], ajustareManuala = '' } = curentRetur
                const totalGarantie = Number(r.total_garantie) || 0

                // Calcul procent cumulat din defecte bifate
                const procentCumulat = Math.min(100, defecteBifate.reduce((acc, id) => {
                  const item = DEFECTE_CONSTATARE.find((d) => d.id === id)
                  return acc + (item ? item.procent : 0)
                }, 0))
                const sumaCalculataAutomat = Math.min(totalGarantie, Math.round((totalGarantie * procentCumulat) / 100))

                // Validare stare & observații (Complet & Intact este valid imediat!)
                let esteValidRetur = true
                let sumaRetinutaCalculata = 0

                if (stareOptiune === 'intact') {
                  sumaRetinutaCalculata = 0
                  esteValidRetur = true
                } else if (stareOptiune === 'partial') {
                  const numRetinut = Number(sumaRetinuta)
                  const sumaValida = !isNaN(numRetinut) && numRetinut > 0 && numRetinut <= totalGarantie
                  const areObservatii = observatii && observatii.trim().length > 0
                  const areDefecteSauSuma = defecteBifate.length > 0 || sumaValida
                  sumaRetinutaCalculata = sumaValida ? numRetinut : sumaCalculataAutomat
                  if (!areDefecteSauSuma || sumaRetinutaCalculata <= 0 || !areObservatii) {
                    esteValidRetur = false
                  }
                } else if (stareOptiune === 'total') {
                  sumaRetinutaCalculata = totalGarantie
                  const areObservatii = observatii && observatii.trim().length > 0
                  if (!areObservatii) {
                    esteValidRetur = false
                  }
                }

                const garantieRestituita = Math.max(0, totalGarantie - sumaRetinutaCalculata)
                const seProceseaza = seProceseazaId === r.id

                return (
                  <div key={r.id} style={styles.deskCardRetur}>
                    {/* Header Card */}
                    <div style={styles.cardTopHeader}>
                      <div style={styles.cardCodBadge}>
                        <span style={styles.cardCodText}>{r.cod_rezervare}</span>
                        <span style={styles.statusPillPredata}>Activă la Client</span>
                      </div>
                      <div style={styles.cardDates}>
                        <span>Ridicată: <strong>{formateazaData(r.data_ridicare)}</strong></span>
                        <span style={styles.dateSeparator}>➜</span>
                        <span style={{ color: '#E11D48', fontWeight: '800' }}>
                          Termen Retur: {formateazaData(r.data_predare)}
                        </span>
                      </div>
                    </div>

                    {/* Detalii Client */}
                    <div style={styles.clientSection}>
                      <div style={{ ...styles.clientAvatar, backgroundColor: '#0284C7' }}>
                        {(r.client_nume || 'C')[0]?.toUpperCase()}
                      </div>
                      <div style={styles.clientInfo}>
                        <div style={{ ...styles.clientNume, display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                          <span>{r.client_nume || 'Client Necunoscut'}</span>
                          <ReputatieBadge
                            reputatie={r.reputatie || 'nou'}
                            motivBlacklist={r.motiv_blacklist}
                            rol={obtineRolClient(r)}
                            compact
                          />
                          {r.client_companie && (
                            <span style={styles.clientCompanie}> • {r.client_companie}</span>
                          )}
                        </div>
                        {obtineRolClient(r) === 'client' && r.reputatie === 'blacklist' && r.motiv_blacklist && (
                          <div style={{ fontSize: '11px', color: '#B91C1C', fontWeight: '700', marginTop: '2px' }}>
                            ⚠️ {r.motiv_blacklist}
                          </div>
                        )}
                        <div style={styles.clientContacts}>
                          {r.client_telefon && (
                            <span style={styles.contactItem}>📞 {r.client_telefon}</span>
                          )}
                          {r.client_email && (
                            <span style={styles.contactItem}>✉️ {r.client_email}</span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Echipamente de verificat la primire */}
                    <div style={styles.itemsSection}>
                      <div style={styles.itemsHeaderTitle}>Echipamente recepționate la tejghea ({r.articole ? r.articole.length : 0} articole):</div>
                      <div style={styles.itemsList}>
                        {r.articole && r.articole.map((art, idx) => (
                          <div key={idx} style={styles.itemRow}>
                            <span style={styles.itemBullet}>•</span>
                            <span style={styles.itemQty}>{art.cantitate}x</span>
                            <span style={styles.itemName}>{art.echipament_nume}</span>
                            <span style={styles.itemCode}>({art.cod_echipament})</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Selector Evaluare Stare Echipamente & Reținere Garanție (Unic Pas Decizional) */}
                    <div style={styles.evaluareContainer}>
                      <div style={styles.evaluareHeader}>
                        <span style={styles.evaluareIcon}>⚖️</span>
                        <div>
                          <div style={styles.evaluareTitle}>Evaluare Stare Echipamente & Politică Garanție</div>
                          <div style={styles.evaluareSubtitle}>Selectează starea în care a fost predat echipamentul la recepție:</div>
                        </div>
                      </div>

                      <div style={styles.optiuniGrid}>
                        {/* Opțiunea A: Intact */}
                        <div
                          onClick={() => handleSelectOptiuneStareRetur(r.id, 'intact', totalGarantie)}
                          style={{
                            ...styles.optiuneCard,
                            ...(stareOptiune === 'intact' ? styles.optiuneCardSelectedIntact : styles.optiuneCardDimmed)
                          }}
                        >
                          <div style={styles.optiuneRadioRow}>
                            <span style={{
                              ...styles.optiuneRadioBullet,
                              ...(stareOptiune === 'intact' ? styles.optiuneRadioBulletActiveIntact : {})
                            }}>
                              {stareOptiune === 'intact' ? '●' : '○'}
                            </span>
                            <span style={styles.optiuneCardHeaderTitle}>Complet & Intact</span>
                          </div>
                          <div style={styles.optiuneDesc}>Restituire 100% garanție</div>
                          <div style={styles.optiuneBadgeIntact}>0 lei reținut (100% eliberat)</div>
                        </div>

                        {/* Opțiunea B: Parțial */}
                        <div
                          onClick={() => handleSelectOptiuneStareRetur(r.id, 'partial', totalGarantie)}
                          style={{
                            ...styles.optiuneCard,
                            ...(stareOptiune === 'partial' ? styles.optiuneCardSelectedPartial : styles.optiuneCardDimmed)
                          }}
                        >
                          <div style={styles.optiuneRadioRow}>
                            <span style={{
                              ...styles.optiuneRadioBullet,
                              ...(stareOptiune === 'partial' ? styles.optiuneRadioBulletActivePartial : {})
                            }}>
                              {stareOptiune === 'partial' ? '●' : '○'}
                            </span>
                            <span style={styles.optiuneCardHeaderTitle}>Piese lipsă / Zgârieturi</span>
                          </div>
                          <div style={styles.optiuneDesc}>Reținere parțială din garanție</div>
                          <div style={styles.optiuneBadgePartial}>Reținere variabilă</div>
                        </div>

                        {/* Opțiunea C: Total */}
                        <div
                          onClick={() => handleSelectOptiuneStareRetur(r.id, 'total', totalGarantie)}
                          style={{
                            ...styles.optiuneCard,
                            ...(stareOptiune === 'total' ? styles.optiuneCardSelectedTotal : styles.optiuneCardDimmed)
                          }}
                        >
                          <div style={styles.optiuneRadioRow}>
                            <span style={{
                              ...styles.optiuneRadioBullet,
                              ...(stareOptiune === 'total' ? styles.optiuneRadioBulletActiveTotal : {})
                            }}>
                              {stareOptiune === 'total' ? '●' : '○'}
                            </span>
                            <span style={styles.optiuneCardHeaderTitle}>Avarii Majore / Nereturnat</span>
                          </div>
                          <div style={styles.optiuneDesc}>Reținere integrală 100%</div>
                          <div style={styles.optiuneBadgeTotal}>Reținut {totalGarantie} lei</div>
                        </div>
                      </div>

                      {/* Configurare Reținere Parțială — Grilă Interactivă de Constatare */}
                      {stareOptiune === 'partial' && (
                        <div style={styles.partialFormBox}>
                          <div style={styles.grilaHeader}>
                            <span style={styles.grilaHeaderTitle}>📋 Grilă Constatare Defecțiuni & Accesorii Lipsă</span>
                            <span style={styles.grilaHeaderBadge}>Calcul automat pe bază de procent din garanție</span>
                          </div>

                          {/* Checkbox-uri grilă defecte */}
                          <div style={styles.defecteGrid}>
                            {DEFECTE_CONSTATARE.map((defect) => {
                              const esteBifat = defecteBifate.includes(defect.id)
                              const valoareDefect = Math.round((totalGarantie * defect.procent) / 100)
                              return (
                                <div
                                  key={defect.id}
                                  onClick={() => handleToggleDefectConstatare(r.id, defect.id, totalGarantie)}
                                  style={{
                                    ...styles.defectCardItem,
                                    ...(esteBifat ? styles.defectCardItemActive : {})
                                  }}
                                >
                                  <div style={{
                                    ...styles.defectCheckbox,
                                    ...(esteBifat ? styles.defectCheckboxActive : {})
                                  }}>
                                    {esteBifat ? '✓' : ''}
                                  </div>
                                  <div style={styles.defectInfoCol}>
                                    <span style={styles.defectLabel}>{defect.label}</span>
                                    <span style={styles.defectValoareTag}>
                                      +{defect.procent}% (~{valoareDefect} lei)
                                    </span>
                                  </div>
                                </div>
                              )
                            })}
                          </div>

                          {/* Sumar automat calculat în timp real */}
                          <div style={styles.calculAutomatCard}>
                            <div style={styles.calculRow}>
                              <span>Procent cumulat aplicat:</span>
                              <strong style={{ color: procentCumulat > 0 ? '#DC2626' : '#15803D' }}>
                                {procentCumulat}% {procentCumulat >= 100 ? '(Plafonat la 100%)' : ''}
                              </strong>
                            </div>
                            <div style={styles.calculRow}>
                              <span>Suma calculată automat de reținut:</span>
                              <strong style={{ color: '#DC2626', fontSize: '14px' }}>
                                {sumaCalculataAutomat} lei
                              </strong>
                            </div>
                            <div style={styles.calculRow}>
                              <span>Garanție returnată clientului:</span>
                              <strong style={{ color: '#15803D', fontSize: '14px' }}>
                                {Math.max(0, totalGarantie - (ajustareManuala !== '' ? Number(ajustareManuala) : sumaCalculataAutomat))} lei
                              </strong>
                            </div>
                          </div>

                          {/* Observații și motiv */}
                          <div style={styles.formRow}>
                            <label style={styles.inputLabel}>
                              Constatare & detalii daune/lipsuri: <span style={styles.requiredStar}>*</span>
                            </label>
                            <input
                              type="text"
                              placeholder="Constatarea se completează automat din checkbox-uri; poți adăuga detalii aici..."
                              value={observatii}
                              onChange={(e) => handleChangeObservatiiRetur(r.id, e.target.value)}
                              style={styles.textInputRequired}
                            />
                          </div>

                          {/* Opțional: Ajustare manuală a sumei */}
                          <div style={styles.ajustareManualaRow}>
                            <label style={styles.inputLabelDimmed}>
                              Ajustare manuală sumă reținută (opțional, doar pentru excepții):
                            </label>
                            <div style={styles.inputWithSuffix}>
                              <input
                                type="number"
                                min="0"
                                max={totalGarantie}
                                placeholder={`Implicit: ${sumaCalculataAutomat}`}
                                value={ajustareManuala}
                                onChange={(e) => handleAjustareManualaSuma(r.id, e.target.value, totalGarantie)}
                                style={styles.numberInput}
                              />
                              <span style={styles.inputSuffix}>lei (max {totalGarantie})</span>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Configurare Reținere Totală */}
                      {stareOptiune === 'total' && (
                        <div style={styles.totalFormBox}>
                          <div style={styles.formRow}>
                            <label style={styles.inputLabel}>
                              Constatare avarie majoră / nerespectare contract: <span style={styles.requiredStar}>*</span>
                            </label>
                            <input
                              type="text"
                              placeholder="Ex: Senzor spart în timpul filmării / Echipamentul nu a fost predat..."
                              value={observatii}
                              onChange={(e) => handleChangeObservatiiRetur(r.id, e.target.value)}
                              style={styles.textInputRequired}
                            />
                          </div>
                        </div>
                      )}

                      {/* Upload Fotografii Justificative Daună / Inspecție în S3 */}
                      <div style={{ marginTop: '16px', padding: '14px', backgroundColor: '#F8FAFC', border: '1.5px dashed #CBD5E1', borderRadius: '8px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                          <label style={{ fontSize: '12px', fontWeight: '800', color: '#1E293B', display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <span>📷</span> Fotografii Justificative Daună / Stare Echipament (S3)
                          </label>
                          <label style={{
                            padding: '6px 12px',
                            backgroundColor: '#0284C7',
                            color: '#FFFFFF',
                            fontSize: '11px',
                            fontWeight: '700',
                            borderRadius: '6px',
                            cursor: seIncarcaPoza[r.id] ? 'not-allowed' : 'pointer'
                          }}>
                            {seIncarcaPoza[r.id] ? 'Se încarcă în S3...' : '+ Încarcă Poză în S3'}
                            <input
                              type="file"
                              accept="image/jpeg,image/png,image/webp,image/avif"
                              style={{ display: 'none' }}
                              disabled={seIncarcaPoza[r.id]}
                              onChange={(e) => handleUploadPozaDauna(r.id, e)}
                            />
                          </label>
                        </div>
                        <div style={{ fontSize: '11px', color: '#64748B', marginBottom: '8px' }}>
                          Formate acceptate: JPEG, PNG, WebP, AVIF (max 5 MB). Validare strictă Magic Bytes și stocare securizată în bucket-ul S3 <code>rentcam-media</code>.
                        </div>

                        {/* Listă Thumbnail-uri poze încărcate */}
                        {(pozeIncarcate[r.id] || []).length > 0 ? (
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', marginTop: '8px' }}>
                            {(pozeIncarcate[r.id] || []).map((p, pIdx) => (
                              <div key={pIdx} style={{ position: 'relative', width: '80px', height: '60px', borderRadius: '6px', overflow: 'hidden', border: '1px solid #CBD5E1' }}>
                                <img
                                  src={p.thumbnailUrl || p.url}
                                  alt={`Daună ${pIdx + 1}`}
                                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                />
                                <button
                                  type="button"
                                  onClick={() => handleStergePoza(r.id, pIdx)}
                                  style={{
                                    position: 'absolute',
                                    top: '2px',
                                    right: '2px',
                                    background: 'rgba(220, 38, 38, 0.85)',
                                    color: '#FFF',
                                    border: 'none',
                                    borderRadius: '50%',
                                    width: '18px',
                                    height: '18px',
                                    fontSize: '10px',
                                    fontWeight: 'bold',
                                    cursor: 'pointer',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center'
                                  }}
                                  title="Șterge poza"
                                >
                                  ×
                                </button>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div style={{ fontSize: '11px', fontStyle: 'italic', color: '#94A3B8' }}>
                            Nicio fotografie atașată. În caz de zgârieturi sau avarii, încarcă imagini doveditoare pentru raportul de daună.
                          </div>
                        )}
                      </div>

                      {/* Observații opționale pentru starea intactă */}
                      {stareOptiune === 'intact' && (
                        <div style={{ marginTop: '10px' }}>
                          <input
                            type="text"
                            placeholder="Observații opționale la retur (ex: Echipament predat curat, baterii încărcate)..."
                            value={observatii}
                            onChange={(e) => handleChangeObservatiiRetur(r.id, e.target.value)}
                            style={styles.textInputOptional}
                          />
                        </div>
                      )}
                    </div>

                    {/* Rezumat Financiar Clar înainte de Confirmare */}
                    <div style={styles.financialSummaryCard}>
                      <div style={styles.summaryRow}>
                        <span style={styles.summaryLabel}>Garanție încasată inițial:</span>
                        <span style={styles.summaryValueBase}>{totalGarantie} lei</span>
                      </div>
                      <div style={styles.summaryRow}>
                        <span style={styles.summaryLabel}>Reținut pentru daune / lipsuri:</span>
                        <span style={{
                          ...styles.summaryValueRetinut,
                          color: sumaRetinutaCalculata > 0 ? '#DC2626' : 'var(--color-text-muted)'
                        }}>
                          {sumaRetinutaCalculata > 0 ? `-${sumaRetinutaCalculata} lei` : '0 lei'}
                        </span>
                      </div>
                      <div style={styles.summaryDivider} />
                      <div style={styles.summaryRowHighlight}>
                        <span style={styles.summaryHighlightLabel}>Garanție de restituit clientului:</span>
                        <span style={styles.summaryHighlightValue}>{garantieRestituita} lei</span>
                      </div>
                    </div>

                    {/* Buton Principal Retur (Activ imediat pentru 'intact', sau când datele de reținere sunt complete) */}
                    <div style={styles.cardActions}>
                      <button
                        onClick={() => handleConfirmaReturul(r)}
                        disabled={!esteValidRetur || seProceseaza}
                        style={{
                          ...styles.btnRetur,
                          ...((!esteValidRetur || seProceseaza) ? styles.btnDisabled : {})
                        }}
                      >
                        {seProceseaza ? (
                          <span>Se procesează...</span>
                        ) : (
                          <>
                            <span style={styles.btnIcon}>💸</span>
                            <span>Confirmă Returul & Procesează Garanția ({garantieRestituita} lei restituit)</span>
                          </>
                        )}
                      </button>

                      {!esteValidRetur && (
                        <div style={styles.hintNoticeRetur}>
                          🔒 {stareOptiune !== 'intact' && (!observatii || !observatii.trim())
                            ? 'Completează obligatoriu motivul daunelor/reținerii în câmpul de observații.'
                            : 'Introdu o sumă validă de reținut pentru a finaliza returul.'}
                        </div>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      ) : (
        /* ================= SECȚIUNEA 3: ISTORIC RAPOARTE DAUNĂ & POZE S3 ================= */
        <div style={styles.sectionContainer}>
          <div style={{ ...styles.sectionHeaderBanner, background: 'linear-gradient(135deg, #991B1B 0%, #DC2626 100%)' }}>
            <div>
              <h2 style={styles.sectionTitle}>
                📋 Istoric Rapoarte de Daună & Fotografii S3
              </h2>
              <p style={styles.sectionSubtitle}>
                Evidența completă a incidentelor constatate la recepția la ghișeu, cu sume reținute din garanție și dovezi foto stocate în S3.
              </p>
            </div>
            <div style={{ ...styles.sectionCounterBadge, backgroundColor: 'rgba(255, 255, 255, 0.2)' }}>
              {rapoarteDauna.length} rapoarte înregistrate
            </div>
          </div>

          {rapoarteDauna.length === 0 ? (
            <div style={styles.emptyState}>
              <div style={styles.emptyIcon}>🛡️</div>
              <div style={styles.emptyTitle}>Niciun raport de daună înregistrat</div>
              <div style={styles.emptyText}>
                Toate echipamentele returnate până în prezent au fost recepționate în stare excelentă, fără daune sau accesorii lipsă.
              </div>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', marginTop: '16px' }}>
              {rapoarteDauna.map((rap) => {
                let pozeArray = []
                try {
                  pozeArray = typeof rap.poze_urls === 'string' ? JSON.parse(rap.poze_urls) : (rap.poze_urls || [])
                } catch (e) {
                  pozeArray = []
                }

                return (
                  <div key={rap.id} style={{ ...styles.deskCard, borderLeft: '4px solid #DC2626' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '12px' }}>
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <span style={styles.cardCodText}>{rap.cod_rezervare}</span>
                          <span style={{ fontSize: '11px', fontWeight: '800', padding: '3px 8px', borderRadius: '4px', backgroundColor: '#FEE2E2', color: '#B91C1C' }}>
                            {rap.tip_dauna}
                          </span>
                        </div>
                        <div style={{ fontSize: '12px', color: '#64748B', marginTop: '4px' }}>
                          Înregistrat de operatorul <strong>{rap.operator_nume}</strong> la {new Date(rap.creat_la).toLocaleString('ro-RO')}
                        </div>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <div style={{ fontSize: '11px', color: '#64748B', fontWeight: '600' }}>Garanție reținută:</div>
                        <div style={{ fontSize: '16px', fontWeight: '900', color: '#DC2626' }}>
                          {rap.suma_retinuta} RON
                        </div>
                      </div>
                    </div>

                    <div style={{ fontSize: '13px', color: '#1E293B', backgroundColor: '#FFF5F5', padding: '10px 14px', borderRadius: '6px', border: '1px solid #FED7D7', marginBottom: '12px' }}>
                      <strong>Descriere constatare:</strong> {rap.descriere}
                    </div>

                    {/* Galerie Fotografii din S3 */}
                    {pozeArray.length > 0 && (
                      <div>
                        <div style={{ fontSize: '11px', fontWeight: '700', color: '#64748B', marginBottom: '6px' }}>
                          Fotografii doveditoare stocate în S3 ({pozeArray.length}):
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
                          {pozeArray.map((p, pIdx) => {
                            const imgSrc = typeof p === 'string' ? p : (p.thumbnailUrl || p.url)
                            const fullSrc = typeof p === 'string' ? p : p.url
                            return (
                              <a key={pIdx} href={fullSrc} target="_blank" rel="noopener noreferrer" style={{ display: 'block' }}>
                                <img
                                  src={imgSrc}
                                  alt={`Dovadă ${pIdx + 1}`}
                                  style={{ width: '90px', height: '70px', objectFit: 'cover', borderRadius: '6px', border: '1.5px solid #CBD5E1', boxShadow: '0 2px 4px rgba(0,0,0,0.08)' }}
                                />
                              </a>
                            )
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

const styles = {
  page: {
    maxWidth: '1440px',
    margin: '0 auto',
    padding: '24px 20px 64px 20px',
    fontFamily: 'var(--font-family)'
  },
  headerCard: {
    backgroundColor: 'var(--color-surface)',
    borderRadius: 'var(--radius-xl)',
    padding: '24px 30px',
    boxShadow: 'var(--shadow-card)',
    border: '1px solid var(--color-border)',
    marginBottom: '20px'
  },
  headerMain: {
    display: 'flex',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: '20px',
    flexWrap: 'wrap',
    marginBottom: '20px'
  },
  headerOverline: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    fontSize: '11px',
    fontWeight: '800',
    letterSpacing: '0.08em',
    color: 'var(--color-text-light)',
    marginBottom: '6px'
  },
  headerDot: {
    color: 'var(--color-primary)'
  },
  roleTag: {
    backgroundColor: '#FFF1F2',
    color: '#E11D48',
    padding: '2px 8px',
    borderRadius: 'var(--radius-full)',
    border: '1px solid #FFE4E6'
  },
  headerTitle: {
    fontSize: '26px',
    fontWeight: '800',
    color: 'var(--color-text)',
    margin: '0 0 6px 0',
    letterSpacing: '-0.02em'
  },
  headerSubtitle: {
    fontSize: '14px',
    color: 'var(--color-text-muted)',
    margin: 0,
    lineHeight: 1.5,
    maxWidth: '780px'
  },
  refreshBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '8px',
    padding: '9px 16px',
    backgroundColor: '#FFFFFF',
    border: '1.5px solid var(--color-border)',
    borderRadius: 'var(--radius-md)',
    fontSize: '13px',
    fontWeight: '700',
    color: 'var(--color-text)',
    cursor: 'pointer',
    transition: 'all var(--motion-fast)'
  },
  refreshIcon: {
    fontSize: '14px'
  },
  subnavContainer: {
    display: 'flex',
    gap: '8px',
    borderTop: '1px solid var(--color-border-subtle)',
    paddingTop: '16px',
    flexWrap: 'wrap'
  },
  subnavTab: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '8px',
    padding: '8px 16px',
    borderRadius: 'var(--radius-md)',
    fontSize: '13px',
    fontWeight: '700',
    border: '1.5px solid transparent',
    cursor: 'pointer',
    transition: 'all var(--motion-fast)'
  },
  subnavTab1Inactive: {
    backgroundColor: '#FFF1F2',
    borderColor: '#FECDD3',
    color: '#E11D48'
  },
  subnavTab2Active: {
    backgroundColor: '#EA580C',
    borderColor: '#EA580C',
    color: '#FFFFFF',
    fontWeight: '800'
  },
  subnavTab3Inactive: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FDE68A',
    color: '#D97706'
  },
  subnavTabDisabled: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '8px',
    padding: '8px 16px',
    borderRadius: 'var(--radius-md)',
    fontSize: '13px',
    fontWeight: '600',
    backgroundColor: '#F1F5F9',
    color: '#94A3B8',
    border: '1px dashed #CBD5E1',
    cursor: 'not-allowed'
  },
  tabStepNumber: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '18px',
    height: '18px',
    borderRadius: '50%',
    backgroundColor: 'rgba(255,255,255,0.2)',
    fontSize: '11px',
    fontWeight: '800'
  },
  successBanner: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    padding: '12px 18px',
    backgroundColor: '#DCFCE7',
    color: '#15803D',
    borderRadius: 'var(--radius-md)',
    border: '1px solid #BBF7D0',
    marginBottom: '18px',
    fontSize: '13px',
    fontWeight: '600'
  },
  errorBanner: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    padding: '12px 18px',
    backgroundColor: '#FEE2E2',
    color: '#B91C1C',
    borderRadius: 'var(--radius-md)',
    border: '1px solid #FECACA',
    marginBottom: '18px',
    fontSize: '13px',
    fontWeight: '600'
  },
  bannerIcon: {
    fontSize: '16px'
  },
  toolbarCard: {
    backgroundColor: 'var(--color-surface)',
    borderRadius: 'var(--radius-xl)',
    padding: '16px 20px',
    boxShadow: 'var(--shadow-card)',
    border: '1px solid var(--color-border)',
    marginBottom: '24px',
    display: 'flex',
    flexDirection: 'column',
    gap: '16px'
  },
  searchWrapper: {
    position: 'relative',
    display: 'flex',
    alignItems: 'center',
    width: '100%'
  },
  searchIcon: {
    position: 'absolute',
    left: '14px',
    fontSize: '15px',
    color: 'var(--color-text-light)'
  },
  searchInput: {
    width: '100%',
    padding: '11px 40px 11px 38px',
    fontSize: '13px',
    fontFamily: 'var(--font-family)',
    backgroundColor: '#FAFAF7',
    border: '1.5px solid var(--color-border)',
    borderRadius: 'var(--radius-md)',
    color: 'var(--color-text)',
    outline: 'none'
  },
  clearSearchBtn: {
    position: 'absolute',
    right: '12px',
    background: 'none',
    border: 'none',
    color: 'var(--color-text-light)',
    cursor: 'pointer',
    fontSize: '14px',
    padding: '4px'
  },
  deskTabsWrapper: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
    gap: '12px'
  },
  deskTabBtn: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    padding: '14px 18px',
    backgroundColor: '#FAFAF7',
    border: '1.5px solid var(--color-border)',
    borderRadius: 'var(--radius-lg)',
    cursor: 'pointer',
    textAlign: 'left',
    transition: 'all var(--motion-fast)'
  },
  deskTabBtnActivePredare: {
    backgroundColor: '#F0FDF4',
    borderColor: '#16A34A',
    boxShadow: '0 2px 10px rgba(22, 163, 74, 0.12)'
  },
  deskTabBtnActiveRetur: {
    backgroundColor: '#F0F9FF',
    borderColor: '#0284C7',
    boxShadow: '0 2px 10px rgba(2, 132, 199, 0.12)'
  },
  deskTabIcon: {
    fontSize: '24px'
  },
  deskTabContent: {
    flex: 1
  },
  deskTabTitle: {
    fontSize: '14px',
    fontWeight: '800',
    color: 'var(--color-text)',
    marginBottom: '2px'
  },
  deskTabSub: {
    fontSize: '12px',
    color: 'var(--color-text-muted)'
  },
  deskBadgePredare: {
    backgroundColor: '#DCFCE7',
    color: '#15803D',
    padding: '4px 10px',
    borderRadius: 'var(--radius-full)',
    fontSize: '12px',
    fontWeight: '800'
  },
  deskBadgeRetur: {
    backgroundColor: '#E0F2FE',
    color: '#0369A1',
    padding: '4px 10px',
    borderRadius: 'var(--radius-full)',
    fontSize: '12px',
    fontWeight: '800'
  },
  sectionContainer: {
    display: 'flex',
    flexDirection: 'column',
    gap: '18px'
  },
  sectionHeaderBanner: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '16px 20px',
    backgroundColor: '#F0FDF4',
    borderRadius: 'var(--radius-lg)',
    border: '1px solid #BBF7D0'
  },
  sectionHeaderBannerRetur: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '16px 20px',
    backgroundColor: '#F0F9FF',
    borderRadius: 'var(--radius-lg)',
    border: '1px solid #BAE6FD'
  },
  sectionTitle: {
    fontSize: '18px',
    fontWeight: '800',
    color: 'var(--color-text)',
    margin: '0 0 4px 0'
  },
  sectionSubtitle: {
    fontSize: '13px',
    color: 'var(--color-text-muted)',
    margin: 0
  },
  sectionCounterBadge: {
    backgroundColor: '#16A34A',
    color: '#FFFFFF',
    padding: '6px 14px',
    borderRadius: 'var(--radius-full)',
    fontSize: '12px',
    fontWeight: '800'
  },
  sectionCounterBadgeRetur: {
    backgroundColor: '#0284C7',
    color: '#FFFFFF',
    padding: '6px 14px',
    borderRadius: 'var(--radius-full)',
    fontSize: '12px',
    fontWeight: '800'
  },
  loadingContainer: {
    padding: '60px 20px',
    textAlign: 'center',
    backgroundColor: 'var(--color-surface)',
    borderRadius: 'var(--radius-xl)',
    border: '1px solid var(--color-border)'
  },
  spinner: {
    width: '32px',
    height: '32px',
    border: '3px solid #E2E8F0',
    borderTopColor: 'var(--color-primary)',
    borderRadius: '50%',
    margin: '0 auto 12px auto',
    animation: 'spin 0.8s linear infinite'
  },
  loadingText: {
    fontSize: '14px',
    color: 'var(--color-text-muted)'
  },
  emptyState: {
    padding: '60px 20px',
    textAlign: 'center',
    backgroundColor: 'var(--color-surface)',
    borderRadius: 'var(--radius-xl)',
    border: '1.5px dashed var(--color-border)'
  },
  emptyIcon: {
    fontSize: '44px',
    marginBottom: '12px'
  },
  emptyTitle: {
    fontSize: '17px',
    fontWeight: '800',
    color: 'var(--color-text)',
    marginBottom: '6px'
  },
  emptyText: {
    fontSize: '13px',
    color: 'var(--color-text-muted)',
    maxWidth: '480px',
    margin: '0 auto'
  },
  cardsGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(440px, 1fr))',
    gap: '20px'
  },
  deskCard: {
    backgroundColor: 'var(--color-surface)',
    borderRadius: 'var(--radius-xl)',
    padding: '20px',
    boxShadow: 'var(--shadow-card)',
    border: '1.5px solid #BBF7D0',
    display: 'flex',
    flexDirection: 'column',
    gap: '14px'
  },
  deskCardRetur: {
    backgroundColor: 'var(--color-surface)',
    borderRadius: 'var(--radius-xl)',
    padding: '20px',
    boxShadow: 'var(--shadow-card)',
    border: '1.5px solid #BAE6FD',
    display: 'flex',
    flexDirection: 'column',
    gap: '14px'
  },
  cardTopHeader: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: '12px',
    borderBottom: '1px solid var(--color-border-subtle)',
    flexWrap: 'wrap',
    gap: '8px'
  },
  cardCodBadge: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px'
  },
  cardCodText: {
    fontFamily: 'var(--font-mono)',
    fontSize: '14px',
    fontWeight: '800',
    color: 'var(--color-text)'
  },
  statusPillConfirmata: {
    backgroundColor: '#DCFCE7',
    color: '#15803D',
    fontSize: '11px',
    fontWeight: '800',
    padding: '2px 8px',
    borderRadius: 'var(--radius-full)'
  },
  statusPillPredata: {
    backgroundColor: '#E0F2FE',
    color: '#0369A1',
    fontSize: '11px',
    fontWeight: '800',
    padding: '2px 8px',
    borderRadius: 'var(--radius-full)'
  },
  cardDates: {
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
    fontSize: '12px',
    color: 'var(--color-text-muted)'
  },
  dateSeparator: {
    color: 'var(--color-text-light)',
    fontSize: '10px'
  },
  clientSection: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    backgroundColor: '#FAFAF7',
    padding: '10px 14px',
    borderRadius: 'var(--radius-md)'
  },
  clientAvatar: {
    width: '36px',
    height: '36px',
    borderRadius: '50%',
    backgroundColor: '#16A34A',
    color: '#FFFFFF',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: '14px',
    fontWeight: '800',
    flexShrink: 0
  },
  clientInfo: {
    flex: 1,
    overflow: 'hidden'
  },
  clientNume: {
    fontSize: '13px',
    fontWeight: '800',
    color: 'var(--color-text)',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis'
  },
  clientCompanie: {
    color: 'var(--color-text-muted)',
    fontWeight: '500'
  },
  clientContacts: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    fontSize: '11px',
    color: 'var(--color-text-light)',
    marginTop: '2px',
    flexWrap: 'wrap'
  },
  contactItem: {
    whiteSpace: 'nowrap'
  },
  itemsSection: {
    backgroundColor: '#FFFFFF',
    border: '1px solid var(--color-border)',
    borderRadius: 'var(--radius-md)',
    padding: '12px 14px'
  },
  itemsHeaderTitle: {
    fontSize: '12px',
    fontWeight: '800',
    color: 'var(--color-text-muted)',
    marginBottom: '8px'
  },
  itemsList: {
    display: 'flex',
    flexDirection: 'column',
    gap: '6px'
  },
  itemRow: {
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
    fontSize: '12px',
    color: 'var(--color-text)'
  },
  itemBullet: {
    color: 'var(--color-primary)'
  },
  itemQty: {
    fontWeight: '800',
    color: '#1C1917',
    fontFamily: 'var(--font-mono)'
  },
  itemName: {
    fontWeight: '600',
    flex: 1
  },
  itemCode: {
    fontSize: '11px',
    color: 'var(--color-text-light)',
    fontFamily: 'var(--font-mono)'
  },
  itemTarifTag: {
    fontSize: '10px',
    backgroundColor: '#FEF3C7',
    color: '#B45309',
    padding: '1px 6px',
    borderRadius: 'var(--radius-sm)',
    fontWeight: '700'
  },
  totalsBox: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '10px 14px',
    backgroundColor: '#FFF7ED',
    borderRadius: 'var(--radius-md)',
    border: '1px solid #FED7AA'
  },
  totalItem: {
    display: 'flex',
    flexDirection: 'column',
    gap: '2px'
  },
  totalLabel: {
    fontSize: '11px',
    color: 'var(--color-text-muted)'
  },
  totalChirieVal: {
    fontSize: '14px',
    fontWeight: '800',
    color: 'var(--color-text)'
  },
  totalGarantieVal: {
    fontSize: '14px',
    fontWeight: '800',
    color: '#C2410C'
  },
  // Checklist Predare Component Modern (Click-to-Toggle)
  checklistCard: {
    backgroundColor: '#F8FAFC',
    border: '1.5px solid #E2E8F0',
    borderRadius: 'var(--radius-lg)',
    padding: '14px 16px',
    display: 'flex',
    flexDirection: 'column',
    gap: '10px'
  },
  checklistHeader: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: '2px'
  },
  checklistHeaderLeft: {
    display: 'flex',
    alignItems: 'center',
    gap: '6px'
  },
  checklistHeaderIcon: {
    fontSize: '15px'
  },
  checklistHeaderTitle: {
    fontSize: '13px',
    fontWeight: '800',
    color: 'var(--color-text)'
  },
  checklistProgressBadge: {
    fontSize: '11px',
    fontWeight: '800',
    color: '#15803D',
    backgroundColor: '#DCFCE7',
    padding: '2px 8px',
    borderRadius: 'var(--radius-full)'
  },
  progressBarTrack: {
    width: '100%',
    height: '5px',
    backgroundColor: '#E2E8F0',
    borderRadius: 'var(--radius-full)',
    overflow: 'hidden'
  },
  progressBarFill: {
    height: '100%',
    transition: 'width 0.25s ease'
  },
  checklistItemsList: {
    display: 'flex',
    flexDirection: 'column',
    gap: '8px'
  },
  checkToggleCard: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    padding: '10px 12px',
    backgroundColor: '#FFFFFF',
    border: '1.5px solid #E2E8F0',
    borderRadius: 'var(--radius-md)',
    cursor: 'pointer',
    transition: 'all 0.15s ease',
    userSelect: 'none'
  },
  checkToggleCardActive: {
    backgroundColor: '#F0FDF4',
    borderColor: '#86EFAC'
  },
  checkIconBox: {
    width: '22px',
    height: '22px',
    borderRadius: '6px',
    border: '2px solid #CBD5E1',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: '13px',
    fontWeight: '800',
    color: '#FFFFFF',
    backgroundColor: '#FFFFFF',
    flexShrink: 0
  },
  checkIconBoxActive: {
    backgroundColor: '#16A34A',
    borderColor: '#16A34A'
  },
  checkCardContent: {
    flex: 1
  },
  checkCardTitle: {
    fontSize: '12px',
    fontWeight: '800',
    color: 'var(--color-text)',
    marginBottom: '2px'
  },
  checkCardDesc: {
    fontSize: '11px',
    color: 'var(--color-text-muted)',
    lineHeight: 1.3
  },
  checkStatusTag: {
    fontSize: '10px',
    fontWeight: '800',
    color: '#64748B',
    backgroundColor: '#F1F5F9',
    padding: '3px 8px',
    borderRadius: 'var(--radius-full)',
    flexShrink: 0
  },
  checkStatusTagActive: {
    color: '#15803D',
    backgroundColor: '#DCFCE7'
  },
  // Evaluare retur & opțiuni cu Spotlight Focus
  evaluareContainer: {
    backgroundColor: '#FFFFFF',
    border: '1.5px solid #BAE6FD',
    borderRadius: 'var(--radius-lg)',
    padding: '16px 18px',
    display: 'flex',
    flexDirection: 'column',
    gap: '14px'
  },
  evaluareHeader: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px'
  },
  evaluareIcon: {
    fontSize: '22px'
  },
  evaluareTitle: {
    fontSize: '14px',
    fontWeight: '800',
    color: 'var(--color-text)'
  },
  evaluareSubtitle: {
    fontSize: '12px',
    color: 'var(--color-text-muted)',
    marginTop: '2px'
  },
  optiuniGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
    gap: '12px'
  },
  optiuneCard: {
    padding: '14px 16px',
    borderRadius: 'var(--radius-lg)',
    cursor: 'pointer',
    transition: 'all 0.2s cubic-bezier(0.16, 1, 0.3, 1)',
    display: 'flex',
    flexDirection: 'column',
    gap: '6px',
    userSelect: 'none'
  },
  // Stare Spotlight: Cardul selectat este mărit (scale 1.03), adus în față (z-index 10) cu umbră puternică
  optiuneCardSelectedIntact: {
    backgroundColor: '#F0FDF4',
    border: '2px solid #16A34A',
    boxShadow: '0 8px 24px rgba(22, 163, 74, 0.22)',
    transform: 'scale(1.03)',
    zIndex: 10,
    opacity: 1
  },
  optiuneCardSelectedPartial: {
    backgroundColor: '#FFFBEB',
    border: '2px solid #F59E0B',
    boxShadow: '0 8px 24px rgba(245, 158, 11, 0.22)',
    transform: 'scale(1.03)',
    zIndex: 10,
    opacity: 1
  },
  optiuneCardSelectedTotal: {
    backgroundColor: '#FEF2F2',
    border: '2px solid #DC2626',
    boxShadow: '0 8px 24px rgba(220, 38, 38, 0.22)',
    transform: 'scale(1.03)',
    zIndex: 10,
    opacity: 1
  },
  // Stare plan secund: Cardurile neselectate rămân la scale 0.97 și opacitate 0.65
  optiuneCardDimmed: {
    backgroundColor: '#FAFAF7',
    border: '1.5px solid #E2E8F0',
    boxShadow: '0 1px 3px rgba(0, 0, 0, 0.04)',
    transform: 'scale(0.97)',
    opacity: 0.65,
    zIndex: 1
  },
  optiuneRadioRow: {
    display: 'flex',
    alignItems: 'center',
    gap: '6px'
  },
  optiuneRadioBullet: {
    fontSize: '13px',
    color: '#94A3B8'
  },
  optiuneRadioBulletActiveIntact: {
    color: '#16A34A',
    fontWeight: '800'
  },
  optiuneRadioBulletActivePartial: {
    color: '#D97706',
    fontWeight: '800'
  },
  optiuneRadioBulletActiveTotal: {
    color: '#DC2626',
    fontWeight: '800'
  },
  optiuneCardHeaderTitle: {
    fontSize: '13px',
    fontWeight: '800',
    color: 'var(--color-text)'
  },
  optiuneDesc: {
    fontSize: '11px',
    color: 'var(--color-text-muted)',
    lineHeight: 1.3
  },
  optiuneBadgeIntact: {
    fontSize: '10px',
    fontWeight: '800',
    color: '#15803D',
    backgroundColor: '#DCFCE7',
    padding: '3px 8px',
    borderRadius: 'var(--radius-sm)',
    alignSelf: 'flex-start',
    marginTop: '4px'
  },
  optiuneBadgePartial: {
    fontSize: '10px',
    fontWeight: '800',
    color: '#B45309',
    backgroundColor: '#FEF3C7',
    padding: '3px 8px',
    borderRadius: 'var(--radius-sm)',
    alignSelf: 'flex-start',
    marginTop: '4px'
  },
  optiuneBadgeTotal: {
    fontSize: '10px',
    fontWeight: '800',
    color: '#B91C1C',
    backgroundColor: '#FEE2E2',
    padding: '3px 8px',
    borderRadius: 'var(--radius-sm)',
    alignSelf: 'flex-start',
    marginTop: '4px'
  },
  partialFormBox: {
    backgroundColor: '#FFFBEB',
    border: '1.5px solid #FDE68A',
    borderRadius: 'var(--radius-md)',
    padding: '14px 16px',
    display: 'flex',
    flexDirection: 'column',
    gap: '12px'
  },
  grilaHeader: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: '8px',
    borderBottom: '1px solid #FDE68A',
    flexWrap: 'wrap',
    gap: '6px'
  },
  grilaHeaderTitle: {
    fontSize: '13px',
    fontWeight: '800',
    color: '#92400E'
  },
  grilaHeaderBadge: {
    fontSize: '11px',
    fontWeight: '700',
    color: '#B45309',
    backgroundColor: '#FEF3C7',
    padding: '2px 8px',
    borderRadius: 'var(--radius-sm)'
  },
  defecteGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
    gap: '8px'
  },
  defectCardItem: {
    display: 'flex',
    alignItems: 'flex-start',
    gap: '10px',
    padding: '8px 12px',
    backgroundColor: '#FFFFFF',
    border: '1.5px solid #FDE68A',
    borderRadius: 'var(--radius-sm)',
    cursor: 'pointer',
    transition: 'all 0.15s ease',
    userSelect: 'none'
  },
  defectCardItemActive: {
    backgroundColor: '#FEF2F2',
    borderColor: '#F87171',
    boxShadow: '0 1px 4px rgba(239, 68, 68, 0.15)'
  },
  defectCheckbox: {
    width: '18px',
    height: '18px',
    borderRadius: '4px',
    border: '1.5px solid #CBD5E1',
    backgroundColor: '#FFFFFF',
    color: '#FFFFFF',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: '11px',
    fontWeight: '900',
    flexShrink: 0,
    marginTop: '2px'
  },
  defectCheckboxActive: {
    backgroundColor: '#EF4444',
    borderColor: '#DC2626'
  },
  defectInfoCol: {
    display: 'flex',
    flexDirection: 'column',
    gap: '2px'
  },
  defectLabel: {
    fontSize: '12px',
    fontWeight: '700',
    color: 'var(--color-text)',
    lineHeight: 1.3
  },
  defectValoareTag: {
    fontSize: '11px',
    fontWeight: '800',
    color: '#DC2626'
  },
  calculAutomatCard: {
    backgroundColor: '#FFFFFF',
    border: '1px solid #FED7AA',
    borderRadius: 'var(--radius-sm)',
    padding: '10px 14px',
    display: 'flex',
    flexDirection: 'column',
    gap: '6px'
  },
  calculRow: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    fontSize: '12px',
    color: 'var(--color-text)'
  },
  ajustareManualaRow: {
    display: 'flex',
    flexDirection: 'column',
    gap: '4px',
    paddingTop: '6px',
    borderTop: '1px dashed #FDE68A'
  },
  inputLabelDimmed: {
    fontSize: '11px',
    fontWeight: '600',
    color: 'var(--color-text-muted)'
  },
  totalFormBox: {
    backgroundColor: '#FEF2F2',
    border: '1.5px solid #FECACA',
    borderRadius: 'var(--radius-md)',
    padding: '12px 14px',
    display: 'flex',
    flexDirection: 'column',
    gap: '10px'
  },
  formRow: {
    display: 'flex',
    flexDirection: 'column',
    gap: '4px'
  },
  inputLabel: {
    fontSize: '11px',
    fontWeight: '800',
    color: 'var(--color-text)'
  },
  requiredStar: {
    color: '#DC2626'
  },
  inputWithSuffix: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px'
  },
  numberInput: {
    width: '120px',
    padding: '8px 10px',
    fontSize: '13px',
    fontWeight: '800',
    fontFamily: 'var(--font-mono)',
    border: '1.5px solid #F59E0B',
    borderRadius: 'var(--radius-sm)',
    backgroundColor: '#FFFFFF',
    outline: 'none',
    color: 'var(--color-text)'
  },
  inputSuffix: {
    fontSize: '11px',
    color: 'var(--color-text-muted)',
    fontWeight: '600'
  },
  textInputRequired: {
    width: '100%',
    padding: '8px 10px',
    fontSize: '12px',
    fontFamily: 'var(--font-family)',
    border: '1.5px solid #FCA5A5',
    borderRadius: 'var(--radius-sm)',
    backgroundColor: '#FFFFFF',
    outline: 'none',
    color: 'var(--color-text)'
  },
  textInputOptional: {
    width: '100%',
    padding: '8px 10px',
    fontSize: '12px',
    fontFamily: 'var(--font-family)',
    border: '1px solid var(--color-border)',
    borderRadius: 'var(--radius-sm)',
    backgroundColor: '#FAFAF7',
    outline: 'none',
    color: 'var(--color-text)'
  },
  // Rezumat Financiar
  financialSummaryCard: {
    backgroundColor: '#F8FAFC',
    border: '1.5px solid #CBD5E1',
    borderRadius: 'var(--radius-lg)',
    padding: '12px 16px',
    display: 'flex',
    flexDirection: 'column',
    gap: '6px'
  },
  summaryRow: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    fontSize: '12px',
    color: 'var(--color-text-muted)'
  },
  summaryLabel: {
    fontWeight: '600'
  },
  summaryValueBase: {
    fontWeight: '700',
    color: 'var(--color-text)',
    fontFamily: 'var(--font-mono)'
  },
  summaryValueRetinut: {
    fontWeight: '800',
    fontFamily: 'var(--font-mono)'
  },
  summaryDivider: {
    height: '1px',
    backgroundColor: '#E2E8F0',
    margin: '4px 0'
  },
  summaryRowHighlight: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    fontSize: '13px',
    fontWeight: '800',
    color: 'var(--color-text)'
  },
  summaryHighlightLabel: {
    color: '#0F172A'
  },
  summaryHighlightValue: {
    color: '#15803D',
    fontSize: '16px',
    fontWeight: '900',
    fontFamily: 'var(--font-mono)'
  },
  cardActions: {
    marginTop: '4px',
    display: 'flex',
    flexDirection: 'column',
    gap: '8px'
  },
  btnPredare: {
    width: '100%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '8px',
    padding: '12px 18px',
    backgroundColor: '#16A34A',
    color: '#FFFFFF',
    border: 'none',
    borderRadius: 'var(--radius-md)',
    fontSize: '13px',
    fontWeight: '800',
    cursor: 'pointer',
    boxShadow: '0 2px 8px rgba(22, 163, 74, 0.25)',
    transition: 'all var(--motion-fast)'
  },
  btnRetur: {
    width: '100%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '8px',
    padding: '12px 18px',
    backgroundColor: '#0284C7',
    color: '#FFFFFF',
    border: 'none',
    borderRadius: 'var(--radius-md)',
    fontSize: '13px',
    fontWeight: '800',
    cursor: 'pointer',
    boxShadow: '0 2px 8px rgba(2, 132, 199, 0.25)',
    transition: 'all var(--motion-fast)'
  },
  btnDisabled: {
    backgroundColor: '#94A3B8',
    color: '#F1F5F9',
    cursor: 'not-allowed',
    boxShadow: 'none',
    opacity: 0.7
  },
  btnIcon: {
    fontSize: '15px'
  },
  hintNotice: {
    fontSize: '11px',
    fontWeight: '600',
    color: '#B45309',
    backgroundColor: '#FFFBEB',
    border: '1px solid #FDE68A',
    borderRadius: 'var(--radius-sm)',
    padding: '6px 10px',
    textAlign: 'center'
  },
  hintNoticeRetur: {
    fontSize: '11px',
    fontWeight: '600',
    color: '#B91C1C',
    backgroundColor: '#FEF2F2',
    border: '1px solid #FECACA',
    borderRadius: 'var(--radius-sm)',
    padding: '6px 10px',
    textAlign: 'center'
  }
}
