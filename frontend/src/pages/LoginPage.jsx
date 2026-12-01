import React, { useState } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { authApi } from '../api/client'
import { seteazaUtilizatorCurent } from '../data/utilizatoriDemo'

function valideazaTelefonInternational(telRaw) {
  if (!telRaw || !String(telRaw).trim()) return null;
  const telCurat = String(telRaw).trim();
  if (!/^[+]?[0-9\s()-]+$/.test(telCurat)) {
    return "Numărul de telefon poate conține doar cifre, spații, paranteze, cratime și prefixul +.";
  }
  const cifre = telCurat.replace(/\D/g, "");

  // România: +40 + exact 9 cifre (11 cifre total) sau 07/02/03 + exact 8 cifre (10 cifre total)
  if (telCurat.startsWith("+40") || (!telCurat.startsWith("+") && cifre.startsWith("40"))) {
    if (cifre.length !== 11 || (!cifre.startsWith("407") && !cifre.startsWith("402") && !cifre.startsWith("403"))) {
      return "Număr invalid pentru România: după +40 trebuie să introduci exact 9 cifre (ex: +40 722 123 456).";
    }
    return null;
  }
  if (!telCurat.startsWith("+") && cifre.startsWith("0")) {
    if (cifre.length !== 10 || (!cifre.startsWith("07") && !cifre.startsWith("02") && !cifre.startsWith("03"))) {
      return "Număr invalid pentru România: formatul național trebuie să aibă exact 10 cifre (ex: 0722 123 456).";
    }
    return null;
  }

  // UK: +44 + exact 10 cifre (12 cifre total)
  if (telCurat.startsWith("+44") || (!telCurat.startsWith("+") && cifre.startsWith("44"))) {
    if (cifre.length !== 12) {
      return "Număr invalid pentru UK: după +44 trebuie să introduci exact 10 cifre (ex: +44 7700 900077).";
    }
    return null;
  }

  // Alte numere internaționale cu prefix +
  if (telCurat.startsWith("+")) {
    if (cifre.length < 8 || cifre.length > 15) {
      return "Număr internațional invalid: trebuie să conțină între 8 și 15 cifre (ex: +49 151 23456789).";
    }
    return null;
  }

  return "Format invalid: folosește prefixul internațional (+40, +44 etc.) sau formatul național 07xx xxx xxx.";
}

export default function LoginPage({ onLoginSuccess }) {
  const navigate = useNavigate()
  const location = useLocation()
  const [tabActiv, setTabActiv] = useState('login') // 'login', 'register' sau 'forgot'
  const aMaiFostAutentificat = localStorage.getItem('rentcam_has_logged_in') === 'true'
  
  // Stare formular
  const [email, setEmail] = useState('')
  const [parola, setParola] = useState('')
  const [nume, setNume] = useState('')
  const [companie, setCompanie] = useState('')
  const [telefon, setTelefon] = useState('')
  const [mesaj, setMesaj] = useState('')
  const [mesajSucces, setMesajSucces] = useState('')
  const [seIncarca, setSeIncarca] = useState(false)

  // Redirecționare inteligentă în funcție de rol
  const redirectioneazaDupaRol = (utilizator) => {
    if (!utilizator) {
      navigate('/')
      return
    }
    if (utilizator.rol === 'admin') {
      navigate('/admin')
      return
    }
    if (utilizator.rol === 'operator') {
      navigate('/operator')
      return
    }
    // Client
    const from = location.state?.from?.pathname
    navigate(from || '/')
  }

  // Autentificare / Înregistrare / Resetare parolă prin formular conectat la API
  const handleSubmit = async (e) => {
    e.preventDefault()
    setMesaj('')
    setMesajSucces('')

    if (tabActiv === 'forgot') {
      if (!email || !email.trim()) {
        setMesaj('Te rugăm să introduci adresa de email pentru resetarea parolei.')
        return
      }
      setSeIncarca(true)
      try {
        const raspuns = await authApi.forgotPassword(email.trim())
        setMesajSucces(
          raspuns.mesaj ||
            'Dacă adresa de email există în sistem, am trimis un mesaj cu linkul de resetare a parolei.'
        )
      } catch (err) {
        setMesaj(err.message || 'Nu s-a putut iniția resetarea parolei.')
      } finally {
        setSeIncarca(false)
      }
      return
    }

    if (!email || !parola) {
      setMesaj('Te rugăm să completezi emailul și parola.')
      return
    }

    if (tabActiv === 'register' && !nume) {
      setMesaj('Te rugăm să introduci numele tău complet.')
      return
    }

    setSeIncarca(true)
    try {
      if (tabActiv === 'register') {
        
    const eroareTel = valideazaTelefonInternational(telefon);
    if (eroareTel) {
      setEroare(eroareTel);
      setSeIncarca(false);
      return;
    }
    const raspuns = await authApi.register({
          nume_complet: nume,
          nume_companie: companie,
          email,
          telefon,
          parola
        })
        if (!raspuns.token || raspuns.necesitaAprobare || Number(raspuns.utilizator?.aprobat) === 0) {
          setMesajSucces(
            raspuns.mesaj ||
              'Contul intern (@rentcam.ro) a fost creat și așteaptă aprobarea unui administrator.'
          )
          setParola('')
          setTabActiv('login')
          return
        }
        const utilizator = raspuns.utilizator
        seteazaUtilizatorCurent(utilizator)
        if (onLoginSuccess) onLoginSuccess(utilizator)
        redirectioneazaDupaRol(utilizator)
      } else {
        const raspuns = await authApi.login(email, parola)
        const utilizator = raspuns.utilizator
        seteazaUtilizatorCurent(utilizator)
        if (onLoginSuccess) onLoginSuccess(utilizator)
        redirectioneazaDupaRol(utilizator)
      }
    } catch (err) {
      setMesaj(err.message || 'A apărut o eroare la autentificare.')
    } finally {
      setSeIncarca(false)
    }
  }

  // Buton rapid Demo Client conectat la API backend cu contul demo din MySQL
  const handleDemoClient = async () => {
    setMesaj('')
    setMesajSucces('')
    setSeIncarca(true)
    try {
      const raspuns = await authApi.login('client@studionord.ro', 'parola123')
      const utilizator = raspuns.utilizator
      seteazaUtilizatorCurent(utilizator)
      if (onLoginSuccess) onLoginSuccess(utilizator)
      redirectioneazaDupaRol(utilizator)
    } catch (err) {
      setMesaj(err.message || 'Eroare la autentificarea contului demo.')
    } finally {
      setSeIncarca(false)
    }
  }

  // Buton rapid Demo Operator Ghișeu conectat la API backend cu contul de operator din MySQL
  const handleDemoOperator = async () => {
    setMesaj('')
    setMesajSucces('')
    setSeIncarca(true)
    try {
      const raspuns = await authApi.login('operator@rentcam.ro', 'parola123')
      const utilizator = raspuns.utilizator
      seteazaUtilizatorCurent(utilizator)
      if (onLoginSuccess) onLoginSuccess(utilizator)
      redirectioneazaDupaRol(utilizator)
    } catch (err) {
      setMesaj(err.message || 'Eroare la autentificarea contului de operator demo.')
    } finally {
      setSeIncarca(false)
    }
  }

  // Buton rapid Demo Administrator conectat la API backend cu contul de admin din MySQL
  const handleDemoAdmin = async () => {
    setMesaj('')
    setMesajSucces('')
    setSeIncarca(true)
    try {
      const raspuns = await authApi.login('admin@rentcam.ro', 'parola123')
      const utilizator = raspuns.utilizator
      seteazaUtilizatorCurent(utilizator)
      if (onLoginSuccess) onLoginSuccess(utilizator)
      redirectioneazaDupaRol(utilizator)
    } catch (err) {
      setMesaj(err.message || 'Eroare la autentificarea contului de administrator demo.')
    } finally {
      setSeIncarca(false)
    }
  }

  return (
    <div style={styles.pageWrapper}>
      <div style={styles.card}>
        {/* Header cu logo cald */}
        <div style={styles.header}>
          <div style={styles.logoPill}>RC</div>
          <h1 style={styles.title}>
            {tabActiv === 'login'
              ? (aMaiFostAutentificat ? 'Bine ai revenit!' : 'Bine ai venit!')
              : (tabActiv === 'register' ? 'Creează cont client' : 'Resetare parolă')}
          </h1>
          <p style={styles.subtitle}>
            Platformă dedicată creatorilor de conținut, fotografilor și echipelor de producție video
          </p>
        </div>

        {/* Tab-uri Login / Înregistrare */}
        <div style={styles.tabsNav}>
          <button
            type="button"
            onClick={() => { setTabActiv('login'); setMesaj(''); setMesajSucces(''); }}
            style={{
              ...styles.tabBtn,
              ...(tabActiv === 'login' || tabActiv === 'forgot' ? styles.tabBtnActive : {})
            }}
          >
            Autentificare
          </button>
          <button
            type="button"
            onClick={() => { setTabActiv('register'); setMesaj(''); setMesajSucces(''); }}
            style={{
              ...styles.tabBtn,
              ...(tabActiv === 'register' ? styles.tabBtnActive : {})
            }}
          >
            Creează cont
          </button>
        </div>

        {mesajSucces && <div style={styles.successBanner}>{mesajSucces}</div>}
        {mesaj && <div style={styles.errorBanner}>{mesaj}</div>}

        {/* Formular de autentificare / înregistrare */}
        <form onSubmit={handleSubmit} style={styles.form}>
          {tabActiv === 'register' && (
            <>
              <div style={styles.formGroup}>
                <label style={styles.label}>Nume complet</label>
                <input
                  type="text"
                  placeholder="Ex: Andrei Ionescu"
                  value={nume}
                  onChange={(e) => setNume(e.target.value)}
                  disabled={seIncarca}
                />
              </div>

              <div style={styles.formGroup}>
                <label style={styles.label}>Studio / Companie (opțional)</label>
                <input
                  type="text"
                  placeholder="Ex: Studio Nord SRL"
                  value={companie}
                  onChange={(e) => setCompanie(e.target.value)}
                  disabled={seIncarca}
                />
              </div>

              <div style={styles.formGroup}>
                <label style={styles.label}>Telefon (opțional)</label>
                <input
                  type="text"
                  placeholder="Ex: +40 722 000 111"
                  value={telefon}
                  onChange={(e) => {
                  const val = e.target.value;
                  const cifre = val.replace(/\D/g, "");
                  if ((val.trim().startsWith("+40") || (!val.trim().startsWith("+") && cifre.startsWith("40"))) && cifre.length > 11) return;
                  if (!val.trim().startsWith("+") && cifre.startsWith("0") && cifre.length > 10) return;
                  if ((val.trim().startsWith("+44") || (!val.trim().startsWith("+") && cifre.startsWith("44"))) && cifre.length > 12) return;
                  if (cifre.length > 15) return;
                  setTelefon(val);
                }}
                  disabled={seIncarca}
                />
              </div>
            </>
          )}

          <div style={styles.formGroup}>
            <label style={styles.label}>Adresă de email</label>
            <input
              type="email"
              placeholder="nume@studio.ro"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={seIncarca}
            />
          </div>

          {tabActiv !== 'forgot' && (
            <div style={styles.formGroup}>
              <div style={styles.passwordLabelRow}>
                <label style={styles.label}>Parolă</label>
                {tabActiv === 'login' && (
                  <button
                    type="button"
                    onClick={() => { setTabActiv('forgot'); setMesaj(''); setMesajSucces(''); }}
                    style={styles.forgotLinkBtn}
                  >
                    Ai uitat parola?
                  </button>
                )}
              </div>
              <input
                type="password"
                placeholder="••••••••"
                value={parola}
                onChange={(e) => setParola(e.target.value)}
                disabled={seIncarca}
              />
            </div>
          )}

          {tabActiv === 'forgot' && (
            <p style={styles.forgotHelperText}>
              Introdu adresa de email asociată contului tău și îți vom trimite un link de resetare valabil 30 de minute.
            </p>
          )}

          <button type="submit" className="btn-primary" style={styles.submitBtn} disabled={seIncarca}>
            {seIncarca
              ? 'Se procesează...'
              : (tabActiv === 'login'
                ? 'Intră în cont'
                : (tabActiv === 'register' ? 'Finalizează contul' : 'Trimite link de resetare'))}
          </button>

          {tabActiv === 'forgot' && (
            <button
              type="button"
              onClick={() => { setTabActiv('login'); setMesaj(''); setMesajSucces(''); }}
              style={styles.backToLoginBtn}
            >
              ← Înapoi la autentificare
            </button>
          )}
        </form>

        {/* Butoane rapide de acces demonstrativ — AFIȘATE EXCLUSIV ÎN MEDIUL DEV */}
        {import.meta.env.DEV && (
          <div style={styles.demoSection}>
            <div style={styles.demoTitle}>Acces Rapid Demonstrativ (Doar în Mediu DEV)</div>
            <div style={styles.demoButtonsGrid}>
              {/* 1. Client Demo */}
              <button
                type="button"
                onClick={handleDemoClient}
                style={styles.demoBtn}
                disabled={seIncarca}
              >
                <span style={styles.demoBtnIcon}>🎬</span>
                <div>
                  <div style={styles.demoBtnName}>Client Demo (Andrei Ionescu)</div>
                  <div style={styles.demoBtnEmail}>client@studionord.ro • Parola: parola123</div>
                </div>
              </button>

              {/* 2. Operator Demo */}
              <button
                type="button"
                onClick={handleDemoOperator}
                style={{
                  ...styles.demoBtn,
                  background: '#FEF2F2',
                  borderColor: '#FECACA'
                }}
                disabled={seIncarca}
              >
                <span style={styles.demoBtnIcon}>📋</span>
                <div>
                  <div style={{ ...styles.demoBtnName, color: 'var(--color-primary)' }}>
                    Demo Operator Ghișeu (RentCam)
                  </div>
                  <div style={styles.demoBtnEmail}>operator@rentcam.ro • Parola: parola123</div>
                </div>
              </button>

              {/* 3. Administrator Demo */}
              <button
                type="button"
                onClick={handleDemoAdmin}
                style={{
                  ...styles.demoBtn,
                  background: '#F5F3FF',
                  borderColor: '#DDD6FE'
                }}
                disabled={seIncarca}
              >
                <span style={styles.demoBtnIcon}>🛡️</span>
                <div>
                  <div style={{ ...styles.demoBtnName, color: '#6D28D9' }}>
                    Demo Administrator (RentCam Suite)
                  </div>
                  <div style={styles.demoBtnEmail}>admin@rentcam.ro • Parola: parola123</div>
                </div>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

const styles = {
  pageWrapper: {
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center',
    padding: '30px 16px'
  },
  card: {
    maxWidth: '480px',
    width: '100%',
    background: '#FFFFFF',
    border: '1.5px solid var(--color-border)',
    borderRadius: 'var(--radius-xl)',
    padding: '36px 32px',
    boxShadow: 'var(--shadow-float)'
  },
  header: {
    textAlign: 'center',
    marginBottom: '24px'
  },
  logoPill: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '48px',
    height: '48px',
    borderRadius: '12px',
    background: 'var(--color-primary-gradient)',
    color: '#FFFFFF',
    fontWeight: '900',
    fontSize: '20px',
    letterSpacing: '1px',
    margin: '0 auto 12px'
  },
  title: {
    fontSize: '24px',
    fontWeight: '800',
    color: 'var(--color-text)',
    marginBottom: '6px'
  },
  subtitle: {
    fontSize: '13px',
    color: 'var(--color-text-muted)',
    lineHeight: 1.5,
    margin: 0
  },
  tabsNav: {
    display: 'flex',
    gap: '8px',
    background: 'var(--color-surface)',
    padding: '4px',
    borderRadius: 'var(--radius-md)',
    marginBottom: '20px'
  },
  tabBtn: {
    flex: 1,
    padding: '10px 14px',
    fontSize: '13px',
    fontWeight: '700',
    color: 'var(--color-text-muted)',
    background: 'transparent',
    border: 'none',
    borderRadius: 'var(--radius-sm)',
    cursor: 'pointer',
    transition: 'all var(--motion-fast)'
  },
  tabBtnActive: {
    background: '#FFFFFF',
    color: 'var(--color-text)',
    boxShadow: 'var(--shadow-subtle)'
  },
  form: {
    display: 'flex',
    flexDirection: 'column',
    gap: '16px'
  },
  formGroup: {
    display: 'flex',
    flexDirection: 'column',
    gap: '6px'
  },
  label: {
    fontSize: '12px',
    fontWeight: '700',
    color: 'var(--color-text-muted)'
  },
  submitBtn: {
    width: '100%',
    padding: '12px',
    fontSize: '14px',
    fontWeight: '800',
    marginTop: '6px'
  },
  passwordLabelRow: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center'
  },
  forgotLinkBtn: {
    background: 'none',
    border: 'none',
    padding: 0,
    color: 'var(--color-primary)',
    fontSize: '12px',
    fontWeight: '700',
    cursor: 'pointer',
    textDecoration: 'underline'
  },
  forgotHelperText: {
    fontSize: '12px',
    color: 'var(--color-text-muted)',
    lineHeight: 1.5,
    margin: 0
  },
  backToLoginBtn: {
    width: '100%',
    padding: '10px',
    background: 'transparent',
    border: '1px solid var(--color-border)',
    borderRadius: 'var(--radius-md)',
    color: 'var(--color-text-muted)',
    fontSize: '13px',
    fontWeight: '700',
    cursor: 'pointer'
  },
  errorBanner: {
    background: '#FEF2F2',
    border: '1px solid #FECACA',
    color: '#DC2626',
    padding: '10px 14px',
    borderRadius: 'var(--radius-md)',
    fontSize: '12px',
    fontWeight: '700',
    marginBottom: '16px'
  },
  successBanner: {
    background: '#F0FDF4',
    border: '1px solid #86EFAC',
    color: '#15803D',
    padding: '10px 14px',
    borderRadius: 'var(--radius-md)',
    fontSize: '12px',
    fontWeight: '700',
    marginBottom: '16px'
  },
  demoSection: {
    marginTop: '28px',
    paddingTop: '20px',
    borderTop: '1px solid var(--color-border)'
  },
  demoTitle: {
    fontSize: '11px',
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: '0.8px',
    color: 'var(--color-accent-orange)',
    textAlign: 'center',
    marginBottom: '12px'
  },
  demoButtonsGrid: {
    display: 'flex',
    flexDirection: 'column',
    gap: '10px'
  },
  demoBtn: {
    width: '100%',
    padding: '12px 16px',
    borderRadius: 'var(--radius-md)',
    border: '1.5px solid #FDBA74',
    background: '#FFF7ED',
    color: 'var(--color-text)',
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    textAlign: 'left',
    cursor: 'pointer',
    transition: 'all var(--motion-fast)'
  },
  demoBtnIcon: {
    fontSize: '24px'
  },
  demoBtnName: {
    fontSize: '13px',
    fontWeight: '800',
    color: 'var(--color-primary)'
  },
  demoBtnEmail: {
    fontSize: '11px',
    color: 'var(--color-text-muted)',
    fontWeight: '600'
  }
}
