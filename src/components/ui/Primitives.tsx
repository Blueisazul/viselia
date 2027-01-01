import React from 'react';

export function Card({
  children,
  className = '',
  style,
}: {
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <section className={`surface-card ${className}`} style={{ padding: '18px 20px', ...style }}>
      {children}
    </section>
  );
}

export function MetricCard({
  label,
  value,
  hint,
  icon,
}: {
  label: string;
  value: string | number;
  hint?: string;
  icon?: React.ReactNode;
}) {
  return (
    <div
      className="surface-card"
      style={{
        padding: '16px 18px',
        display: 'flex',
        flexDirection: 'column',
        gap: '6px',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: 'var(--text-secondary)' }}>
        <span style={{ fontSize: '12px', fontWeight: 600, letterSpacing: '0.01em' }}>{label}</span>
        {icon && <span style={{ color: 'var(--accent-600)' }}>{icon}</span>}
      </div>
      <div style={{ fontSize: '26px', fontWeight: 700, color: 'var(--text-primary)', lineHeight: 1.15 }}>
        {value}
      </div>
      {hint && <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{hint}</div>}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div
      className="surface-card"
      style={{
        padding: '44px 24px',
        textAlign: 'center',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: '12px',
      }}
    >
      <div
        style={{
          width: '48px',
          height: '48px',
          borderRadius: 'var(--radius-md)',
          backgroundColor: 'var(--accent-50)',
          color: 'var(--accent-600)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {icon}
      </div>
      <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 600, color: 'var(--text-primary)' }}>{title}</h3>
      <p style={{ margin: 0, maxWidth: '460px', fontSize: '13.5px', color: 'var(--text-secondary)' }}>{description}</p>
      {action && <div style={{ marginTop: '6px' }}>{action}</div>}
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirmar eliminación',
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (!open) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(20, 24, 36, 0.45)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 80,
        padding: '16px',
      }}
    >
      <div
        className="surface-card"
        style={{
          maxWidth: '440px',
          width: '100%',
          padding: '22px',
          boxShadow: 'var(--shadow-md)',
        }}
      >
        <h3 id="confirm-dialog-title" style={{ margin: '0 0 8px', fontSize: '16px', fontWeight: 700 }}>
          {title}
        </h3>
        <p style={{ margin: '0 0 18px', fontSize: '13.5px', color: 'var(--text-secondary)' }}>{message}</p>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
          <button type="button" className="btn-secondary" onClick={onCancel}>
            Cancelar
          </button>
          <button type="button" className="btn-danger" onClick={onConfirm}>
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export function BarChart({
  items,
  maxItems = 12,
  emptyMessage = 'Sin datos suficientes para graficar.',
}: {
  items: Array<{ label: string; value: number; sublabel?: string; accent?: boolean }>;
  maxItems?: number;
  emptyMessage?: string;
}) {
  const sliced = items.slice(0, maxItems);
  if (sliced.length === 0) {
    return <p style={{ color: 'var(--text-muted)', fontSize: '13px', margin: 0 }}>{emptyMessage}</p>;
  }
  const maxVal = Math.max(...sliced.map((i) => i.value), 1);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }} role="list">
      {sliced.map((item) => {
        const pct = Math.max(3, Math.round((item.value / maxVal) * 100));
        return (
          <div key={item.label} role="listitem" style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '8px' }}>
              <span
                style={{
                  fontSize: '12.5px',
                  fontWeight: 500,
                  color: 'var(--text-primary)',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
                title={item.label}
              >
                {item.label}
              </span>
              <span style={{ fontSize: '12px', color: 'var(--text-secondary)', fontWeight: 600, flexShrink: 0 }}>
                {item.value}
                {item.sublabel ? ` · ${item.sublabel}` : ''}
              </span>
            </div>
            <div
              style={{
                width: '100%',
                height: '8px',
                backgroundColor: 'var(--bg-surface-subtle)',
                borderRadius: 'var(--radius-full)',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  width: `${pct}%`,
                  height: '100%',
                  backgroundColor: item.accent ? 'var(--accent-600)' : 'var(--accent-500)',
                  borderRadius: 'var(--radius-full)',
                  transition: 'width 240ms ease',
                }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
