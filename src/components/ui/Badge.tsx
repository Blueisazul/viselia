import React from 'react';
import type { DataStatus } from '../../types/domain';

type BadgeVariant = 'neutral' | 'accent' | 'success' | 'warning' | 'danger' | 'info';

const VARIANT_STYLES: Record<BadgeVariant, React.CSSProperties> = {
  neutral: {
    backgroundColor: 'var(--status-neutral-bg)',
    color: 'var(--status-neutral-text)',
  },
  accent: {
    backgroundColor: 'var(--accent-50)',
    color: 'var(--accent-700)',
  },
  success: {
    backgroundColor: 'var(--status-success-bg)',
    color: 'var(--status-success-text)',
  },
  warning: {
    backgroundColor: 'var(--status-warning-bg)',
    color: 'var(--status-warning-text)',
  },
  danger: {
    backgroundColor: 'var(--status-danger-bg)',
    color: 'var(--status-danger-text)',
  },
  info: {
    backgroundColor: 'var(--status-info-bg)',
    color: 'var(--status-info-text)',
  },
};

export function Badge({
  children,
  variant = 'neutral',
  title,
}: {
  children: React.ReactNode;
  variant?: BadgeVariant;
  title?: string;
}) {
  return (
    <span
      title={title}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '4px',
        padding: '2px 8px',
        fontSize: '11.5px',
        fontWeight: 600,
        lineHeight: 1.4,
        borderRadius: 'var(--radius-full)',
        border: 'none',
        whiteSpace: 'nowrap',
        ...VARIANT_STYLES[variant],
      }}
    >
      {children}
    </span>
  );
}

const STATUS_META: Record<DataStatus, { label: string; variant: BadgeVariant; desc: string }> = {
  available: { label: 'Disponible', variant: 'success', desc: 'Dato observado válido en la fuente original' },
  missing: { label: 'Ausente', variant: 'neutral', desc: 'No presente en la fuente original (no es cero)' },
  not_applicable: { label: 'No aplicable', variant: 'neutral', desc: 'Campo no aplicable a este registro' },
  unrecognized: { label: 'No reconocido', variant: 'danger', desc: 'Formato no reconocido durante la validación' },
  incomplete: { label: 'Incompleto', variant: 'warning', desc: 'Dato parcial o con indicador de truncamiento' },
  invalid: { label: 'Inválido', variant: 'danger', desc: 'Valor imposible o incoherente detectado en validación' },
  inferred: { label: 'Inferido', variant: 'info', desc: 'Valor calculado matemáticamente a partir de campos observados' },
};

export function DataStatusBadge({ status, note }: { status: DataStatus; note?: string }) {
  const meta = STATUS_META[status];
  return (
    <Badge variant={meta.variant} title={note ?? meta.desc}>
      {meta.label}
    </Badge>
  );
}
