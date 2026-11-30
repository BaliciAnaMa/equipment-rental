import React, { useState } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { authApi } from '../api/client'
import { seteazaUtilizatorCurent } from '../data/utilizatoriDemo'

export default function LoginPage({ onLoginSuccess }) {
  const navigate = useNavigate()
  const location = useLocation()
  const [tabActiv, setTabActiv] = useState('login') // 'login' sau 'register'
  
  // Stare formular
  const [email, setEmail] = useState('')
  const [parola, setParola] = useState('')
  const [nume, setNume] = useState('')
  const [companie, setCompanie] = useState('')
  const [telefon, setTelefon] = useState('')
  const [mesaj, setMesaj] = useState('')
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

  // Autentificare prin formular conectat la API
  const handleSubmit = async (e) => {
    e.preventDefault()
    setMesaj('')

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
        const raspuns = await authApi.register({
          nume_complet: nume,
          nume_companie: companie,
          email,
          telefon,
          parola
        })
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
    setSeIncarca(true)
    try {
      const raspuns = await authApi.login('client@rentcam.ro', 'parola123')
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
    setSeIncarca(true)
    try {
      const raspuns = await authApi.login('admin@administrator.ro', 'parola123')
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
            {tabActiv === 'login' ? 'Bine ai revenit' : 'Creează cont client'}
          </h1>
          <p style={styles.subtitle}>
            Platformă dedicată cineaștilor, fotografilor și studiourilor independente
          </p>
        </div>

        {/* Tab-uri Login / Înregistrare */}
        <div style={styles.tabsNav}>
          <button
            type="button"
            onClick={() => { setTabActiv('login'); setMesaj(''); }}
            style={{
              ...styles.tabBtn,
              ...(tabActiv === 'login' ? styles.tabBtnActive : {})
            }}
          >
            Autentificare
          </button>
          <button
            type="button"
            onClick={() => { setTabActiv('register'); setMesaj(''); }}
            style={{
              ...styles.tabBtn,
              ...(tabActiv === 'register' ? styles.tabBtnActive : {})
            }}
          >
            Creează cont
          </button>
        </div>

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
                  onChange={(e) => setTelefon(e.target.value)}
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

          <div style={styles.formGroup}>
            <label style={styles.label}>Parolă</label>
            <input
              type="password"
              placeholder="••••••••"
              value={parola}
              onChange={(e) => setParola(e.target.value)}
              disabled={seIncarca}
            />
          </div>

          <button type="submit" className="btn-primary" style={styles.submitBtn} disabled={seIncarca}>
            {seIncarca ? 'Se procesează...' : (tabActiv === 'login' ? 'Intră în cont' : 'Finalizează contul')}
          </button>
        </form>

        {/* Butoane rapide de acces demonstrativ */}
        <div style={styles.demoSection}>
          <div style={styles.demoTitle}>Acces Rapid Demonstrativ (MySQL)</div>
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
                <div style={styles.demoBtnEmail}>client@rentcam.ro • Parola: parola123</div>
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
                <div style={styles.demoBtnEmail}>admin@administrator.ro • Parola: parola123</div>
              </div>
            </button>
          </div>
        </div>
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
