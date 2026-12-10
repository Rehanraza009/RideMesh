// ==============================================================================
// GOOGLE ACCOUNT PICKER MODAL (DEMO AUTHENTICATION FLOW)
// Zero-friction demo accounts: Passenger, Driver, and Both (Dual Role)
// Clearly marked as Demo Accounts ready for Firebase Authentication
// ==============================================================================
import React from 'react';
import { useRideMesh } from '../../context/RideMeshContext';
import { X, CheckCircle2, ShieldCheck, Sparkles } from 'lucide-react';

export const GoogleAccountPickerModal = () => {
  const { isGooglePickerOpen, setIsGooglePickerOpen, loginWithDemo, demoAccounts } = useRideMesh();

  if (!isGooglePickerOpen) return null;

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(5, 31, 32, 0.72)',
        backdropFilter: 'blur(6px)',
        zIndex: 999,
        display: 'flex',
        alignItems: 'flex-end',
        justifyContent: 'center'
      }}
      onClick={() => setIsGooglePickerOpen(false)}
    >
      <div
        style={{
          width: '100%',
          maxWidth: 440,
          background: 'var(--rm-surface, #FFFFFF)',
          color: 'var(--rm-text-primary, #051F20)',
          borderTopLeftRadius: 28,
          borderTopRightRadius: 28,
          borderTop: '1px solid var(--rm-border)',
          padding: '24px 20px 32px 20px',
          boxShadow: '0 -12px 36px rgba(5, 31, 32, 0.35)'
        }}
        onClick={e => e.stopPropagation()}
      >
        {/* Drag handle */}
        <div
          style={{
            width: 40,
            height: 4,
            borderRadius: 2,
            background: 'var(--rm-sage, #8EB69B)',
            margin: '0 auto 16px auto'
          }}
        />

        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <svg width="24" height="24" viewBox="0 0 24 24">
              <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
              <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"/>
              <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/>
            </svg>
            <h3 style={{ fontSize: '1.15rem', fontWeight: '800', color: 'var(--rm-text-primary)', margin: 0 }}>
              Sign in with Google
            </h3>
          </div>

          <button
            onClick={() => setIsGooglePickerOpen(false)}
            style={{
              width: 32,
              height: 32,
              borderRadius: '50%',
              background: 'var(--rm-surface-subtle)',
              border: 'none',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--rm-text-muted)',
              cursor: 'pointer'
            }}
          >
            <X size={18} />
          </button>
        </div>

        <p style={{ fontSize: '0.84rem', color: 'var(--rm-text-muted)', lineHeight: 1.4, margin: '0 0 16px 0' }}>
          Select a demo account to continue with RideMesh:
        </p>

        {/* Demo Account Cards List */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 18 }}>
          {demoAccounts.map(acc => (
            <div
              key={acc.id}
              onClick={() => loginWithDemo(acc.id)}
              className="rm-interactive-card"
              style={{
                padding: '14px 16px',
                borderRadius: 18,
                background: 'var(--rm-surface-card)',
                border: '1.5px solid var(--rm-border)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                cursor: 'pointer'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                <img
                  src={acc.avatar}
                  alt={acc.name}
                  style={{
                    width: 46,
                    height: 46,
                    borderRadius: 16,
                    objectFit: 'cover',
                    border: '2px solid var(--rm-primary)'
                  }}
                />
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span style={{ fontSize: '0.96rem', fontWeight: '800', color: 'var(--rm-text-primary)' }}>
                      {acc.name}
                    </span>
                    <span className="rm-match-badge" style={{ fontSize: '0.64rem', padding: '1px 6px' }}>
                      {acc.roleLabel}
                    </span>
                  </div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--rm-text-muted)', marginTop: 1 }}>
                    {acc.email}
                  </div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--rm-primary)', fontWeight: '600', marginTop: 2 }}>
                    {acc.desc}
                  </div>
                </div>
              </div>

              <div
                style={{
                  width: 26,
                  height: 26,
                  borderRadius: '50%',
                  background: 'var(--rm-mint-soft)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: 'var(--rm-forest)'
                }}
              >
                <CheckCircle2 size={16} />
              </div>
            </div>
          ))}
        </div>

        {/* Demo Notice */}
        <div
          style={{
            background: 'var(--rm-surface-tint)',
            border: '1px solid var(--rm-border)',
            borderRadius: 12,
            padding: '10px 14px',
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            fontSize: '0.74rem',
            color: 'var(--rm-text-secondary)'
          }}
        >
          <Sparkles size={16} style={{ color: 'var(--rm-primary)', flexShrink: 0 }} />
          <span>
            <strong>Demo Mode:</strong> Signs in locally for testing. Connects to live Firebase Auth when production keys are configured.
          </span>
        </div>
      </div>
    </div>
  );
};
