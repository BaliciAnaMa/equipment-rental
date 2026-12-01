import React, { useState } from 'react'
import { Link, useSearchParams, useNavigate } from 'react-router-dom'
import { authApi } from '../api/client'

export default function ResetPasswordPage() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const token = searchParams.get('token') || ''

  const [parolaNoua, setParolaNoua] = useState('')
  const [confirmareParola, setConfirmareParola] = useState('')
  const [eroare, setEroare] = useState('')
  const [mesajSucces, setMesajSucces] = useState('')
  const [seTrimite, setSeTrimite] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setEroare('')
    setMesajSucces('')

    if (!token) {
      setEroare('Link-ul de resetare este invalid (lipsește token-ul).')
      return
    }
    if (!parolaNoua || parolaNoua.length < 6) {
      setEroare('Parola nouă trebuie să conțină cel puțin 6 caractere.')
      return
    }
    if (parolaNoua !== confirmareParola) {
      setEroare('Cele două parole nu coincid.')
      return
    }

    setSeTrimite(true)
    try {
      const res = await authApi.resetPassword(token, parolaNoua)
      setMesajSucces(res.mesaj || 'Parola a fost resetată cu succes!')
      setTimeout(() => {
        navigate('/login')
      }, 2500)
    } catch (err) {
      setEroare(err.message || 'Nu s-a putut reseta parola.')
    } finally {
      setSeTrimite(false)
    }
  }

  return (
    <div style={styles.pageWrapper}>
      <div style={styles.card}>
        <div style={styles.header}>
          <div style={styles.logoPill}>RC</div>
          <h1 style={styles.title}>Setează o parolă nouă</h1>
          <p style={styles.subtitle}>
            Introdu noua parolă pentru contul tău RentCam.
          </p>
        </div>

        {eroare && <div style={styles.errorBanner}>{eroare}</div>}
        {mesajSucces && <div style={styles.successBanner}>{mesajSucces}</div>}

        {!token ? (
          <div style={{ textAlign: 'center' }}>
            <p style={{ fontSize: '13px', color: 'var(--color-text-muted)', marginBottom: '16px' }}>
              Link-ul accesat nu conține un token valid de resetare.
            </p>
            <Link to="/login" className="btn-primary" style={styles.loginBtn}>
              Înapoi la Autentificare
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} style={styles.form}>
            <div style={styles.formGroup}>
              <label style={styles.label}>Parolă nouă (minim 6 caractere)</label>
              <input
                type="password"
                placeholder="••••••••"
                value={parolaNoua}
                onChange={(e) => setParolaNoua(e.target.value)}
                disabled={seTrimite || Boolean(mesajSucces)}
              />
            </div>

            <div style={styles.formGroup}>
              <label style={styles.label}>Confirmă parola nouă</label>
              <input
                type="password"
                placeholder="••••••••"
                value={confirmareParola}
                onChange={(e) => setConfirmareParola(e.target.value)}
                disabled={seTrimite || Boolean(mesajSucces)}
              />
            </div>

            <button
              type="submit"
              className="btn-primary"
              style={styles.submitBtn}
              disabled={seTrimite || Boolean(mesajSucces)}
            >
              {seTrimite ? 'Se salvează...' : 'Salvează parola nouă'}
            </button>

            <Link to="/login" style={styles.backLink}>
              ← Înapoi la autentificare
            </Link>
          </form>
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
    maxWidth: '460px',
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
    fontSize: '22px',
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
    marginTop: '4px'
  },
  loginBtn: {
    display: 'inline-block',
    padding: '10px 20px',
    textDecoration: 'none',
    fontSize: '14px',
    fontWeight: '800'
  },
  backLink: {
    textAlign: 'center',
    fontSize: '13px',
    fontWeight: '700',
    color: 'var(--color-text-muted)',
    textDecoration: 'none',
    marginTop: '4px'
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
  }
}
