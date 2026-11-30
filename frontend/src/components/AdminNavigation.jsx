import React from 'react';
import { useNavigate, useLocation } from 'react-router-dom';

/**
 * Sub-navigație unitară pentru Panoul de Administrare RentCam.
 * Utilizează paleta caldă caldă RentCam:
 * Tab 1: Roșu / Coral (#e11d48, #ef4444)
 * Tab 2: Portocaliu cald (#ea580c)
 * Tab 3: Galben / Chihlimbar Amber (#d97706)
 */
export default function AdminNavigation({ utilizatorCurent, titlu, subtitlu, onRefresh, seIncarca }) {
  const navigate = useNavigate();
  const location = useLocation();

  const taburi = [
    {
      cale: '/admin',
      nr: '1',
      eticheta: '1. Catalog Echipamente',
      accentColor: '#E11D48',
      activeBg: '#FFF1F2',
      activeBorder: '#FECDD3',
      inactiveBg: '#FFFFFF',
      inactiveBorder: '#E2E8F0',
      badgeActiveBg: '#EF4444',
      badgeActiveText: '#FFFFFF',
      badgeInactiveBg: '#FFE4E6',
      badgeInactiveText: '#E11D48',
      descriere: 'Adăugare, editare, stocuri și categorii'
    },
    {
      cale: '/admin/utilizatori',
      nr: '2',
      eticheta: '2. Utilizatori & Roluri',
      accentColor: '#EA580C',
      activeBg: '#FFF7ED',
      activeBorder: '#FED7AA',
      inactiveBg: '#FFFFFF',
      inactiveBorder: '#E2E8F0',
      badgeActiveBg: '#EA580C',
      badgeActiveText: '#FFFFFF',
      badgeInactiveBg: '#FFEDD5',
      badgeInactiveText: '#EA580C',
      descriere: 'Gestionare conturi, drepturi și roluri'
    },
    {
      cale: '/admin/rapoarte',
      nr: '3',
      eticheta: '3. Rapoarte & Venituri',
      accentColor: '#D97706',
      activeBg: '#FFFBEB',
      activeBorder: '#FDE68A',
      inactiveBg: '#FFFFFF',
      inactiveBorder: '#E2E8F0',
      badgeActiveBg: '#D97706',
      badgeActiveText: '#FFFFFF',
      badgeInactiveBg: '#FEF3C7',
      badgeInactiveText: '#D97706',
      descriere: 'KPI financiari, garanții și top echipamente'
    }
  ];

  return (
    <div style={styles.headerCard}>
      <div style={styles.headerMain}>
        <div>
          <div style={styles.headerOverline}>
            <span>PANOU ADMINISTRARE</span>
            <span style={styles.headerDot}>•</span>
            <span style={styles.roleTag}>ROL: {utilizatorCurent?.rol?.toUpperCase() || 'ADMIN'}</span>
            <span style={styles.headerDot}>•</span>
            <span style={styles.userEmail}>{utilizatorCurent?.email}</span>
          </div>
          <h1 style={styles.headerTitle}>{titlu || 'Panou de Administrare RentCam'}</h1>
          <p style={styles.headerSubtitle}>
            {subtitlu || 'Gestiune completă a catalogului, rolurilor de utilizator și performanței financiare.'}
          </p>
        </div>

        <div style={styles.headerActions}>
          {onRefresh && (
            <button
              onClick={onRefresh}
              disabled={seIncarca}
              style={{
                ...styles.refreshBtn,
                opacity: seIncarca ? 0.7 : 1,
                cursor: seIncarca ? 'wait' : 'pointer'
              }}
              title="Reîmprospătează datele"
            >
              <span style={{ ...styles.refreshIcon, display: 'inline-block', transform: seIncarca ? 'rotate(180deg)' : 'none', transition: 'transform 0.4s' }}>
                🔄
              </span>
              <span>{seIncarca ? 'Se încarcă...' : 'Actualizează'}</span>
            </button>
          )}

          <button
            onClick={() => navigate('/operator')}
            style={styles.switchOperatorBtn}
            title="Deschide panoul de operator la ghișeu"
          >
            <span>📋 Ghișeu Operator</span>
          </button>
        </div>
      </div>

      {/* Sub-navigație caldă identică cu OperatorDashboardPage */}
      <div style={styles.subnavContainer}>
        {taburi.map((tab) => {
          const esteActiv = location.pathname === tab.cale;
          return (
            <button
              key={tab.cale}
              onClick={() => navigate(tab.cale)}
              style={{
                ...styles.subnavTab,
                backgroundColor: esteActiv ? tab.activeBg : tab.inactiveBg,
                borderColor: esteActiv ? tab.activeBorder : tab.inactiveBorder,
                color: esteActiv ? tab.accentColor : 'var(--color-text-muted, #475569)',
                boxShadow: esteActiv ? 'var(--shadow-subtle, 0 1px 3px rgba(0,0,0,0.05))' : 'none'
              }}
            >
              <span
                style={{
                  ...styles.tabStepNumber,
                  backgroundColor: esteActiv ? tab.badgeActiveBg : tab.badgeInactiveBg,
                  color: esteActiv ? tab.badgeActiveText : tab.badgeInactiveText
                }}
              >
                {tab.nr}
              </span>
              <div style={styles.tabTextCol}>
                <span style={{
                  ...styles.tabLabel,
                  fontWeight: esteActiv ? '800' : '700'
                }}>
                  {tab.eticheta}
                </span>
                <span style={styles.tabDesc}>{tab.descriere}</span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

const styles = {
  headerCard: {
    backgroundColor: '#FFFFFF',
    border: '1.5px solid var(--color-border, #E2E8F0)',
    borderRadius: 'var(--radius-xl, 16px)',
    padding: '24px 28px',
    boxShadow: 'var(--shadow-sm, 0 1px 3px rgba(0,0,0,0.05))',
    marginBottom: '24px'
  },
  headerMain: {
    display: 'flex',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: '20px',
    marginBottom: '20px',
    flexWrap: 'wrap'
  },
  headerOverline: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    fontSize: '11px',
    fontWeight: '800',
    color: 'var(--color-accent-orange, #EA580C)',
    letterSpacing: '1px',
    textTransform: 'uppercase',
    marginBottom: '6px',
    flexWrap: 'wrap'
  },
  headerDot: {
    color: 'var(--color-border, #CBD5E1)'
  },
  roleTag: {
    backgroundColor: '#FEF2F2',
    color: '#B91C1C',
    padding: '2px 8px',
    borderRadius: 'var(--radius-full, 9999px)',
    border: '1px solid #FECACA',
    fontSize: '10px'
  },
  userEmail: {
    color: '#64748B',
    fontSize: '11px',
    fontWeight: '600',
    textTransform: 'none'
  },
  headerTitle: {
    fontSize: '24px',
    fontWeight: '900',
    color: 'var(--color-text, #0F172A)',
    letterSpacing: '-0.5px',
    marginBottom: '4px'
  },
  headerSubtitle: {
    fontSize: '13px',
    color: 'var(--color-text-muted, #64748B)',
    lineHeight: 1.4,
    margin: 0
  },
  headerActions: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px'
  },
  refreshBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '8px',
    padding: '8px 16px',
    backgroundColor: '#FFF7ED',
    border: '1.5px solid #FDBA74',
    borderRadius: 'var(--radius-md, 10px)',
    color: 'var(--color-text, #0F172A)',
    fontWeight: '700',
    fontSize: '13px',
    cursor: 'pointer'
  },
  refreshIcon: {
    fontSize: '14px'
  },
  switchOperatorBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '6px',
    padding: '8px 16px',
    backgroundColor: '#FEF2F2',
    border: '1.5px solid #FECACA',
    borderRadius: 'var(--radius-md, 10px)',
    color: '#E11D48',
    fontWeight: '700',
    fontSize: '13px',
    cursor: 'pointer'
  },
  subnavContainer: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
    gap: '12px',
    borderTop: '1.5px solid #F1F5F9',
    paddingTop: '16px'
  },
  subnavTab: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    padding: '12px 18px',
    borderRadius: 'var(--radius-md, 10px)',
    border: '1.5px solid #E2E8F0',
    fontSize: '13px',
    textAlign: 'left',
    cursor: 'pointer',
    transition: 'all 0.15s ease'
  },
  tabStepNumber: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '26px',
    height: '26px',
    borderRadius: '50%',
    fontSize: '12px',
    fontWeight: '900',
    flexShrink: 0
  },
  tabTextCol: {
    display: 'flex',
    flexDirection: 'column'
  },
  tabLabel: {
    fontSize: '13px'
  },
  tabDesc: {
    fontSize: '11px',
    color: '#94A3B8',
    marginTop: '2px'
  }
};
