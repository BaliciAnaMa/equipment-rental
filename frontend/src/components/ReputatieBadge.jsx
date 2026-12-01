import React from 'react'

const STILURI_REPUTATIE = {
  blacklist: {
    label: 'Blacklist',
    bg: '#FEE2E2',
    color: '#B91C1C',
    border: '#FECACA',
    icon: '⛔'
  },
  punctual: {
    label: 'Punctual',
    bg: '#DCFCE7',
    color: '#15803D',
    border: '#86EFAC',
    icon: '✓'
  },
  nou: {
    label: 'Client nou',
    bg: '#EFF6FF',
    color: '#1D4ED8',
    border: '#BFDBFE',
    icon: '★'
  }
}

export default function ReputatieBadge({ reputatie = 'nou', motivBlacklist = null, compact = false, rol = 'client' }) {
  if (rol && rol !== 'client') {
    return (
      <span
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          padding: compact ? '2px 7px' : '3px 9px',
          borderRadius: '9999px',
          fontSize: compact ? '10px' : '11px',
          fontWeight: '600',
          backgroundColor: '#F8FAFC',
          color: '#64748B',
          border: '1px solid #E2E8F0',
          whiteSpace: 'nowrap'
        }}
      >
        Personal intern
      </span>
    )
  }

  const cfg = STILURI_REPUTATIE[reputatie] || STILURI_REPUTATIE.nou

  return (
    <span
      title={reputatie === 'blacklist' && motivBlacklist ? motivBlacklist : cfg.label}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '4px',
        padding: compact ? '2px 7px' : '3px 9px',
        borderRadius: '9999px',
        fontSize: compact ? '10px' : '11px',
        fontWeight: '800',
        backgroundColor: cfg.bg,
        color: cfg.color,
        border: `1px solid ${cfg.border}`,
        whiteSpace: 'nowrap'
      }}
    >
      <span>{cfg.icon}</span>
      <span>{cfg.label}</span>
    </span>
  )
}
