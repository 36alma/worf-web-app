import type {ReactNode} from 'react';
import {useTranslations} from 'next-intl';
import Modal from '@/components/ui/Modal';
import type {OAuthClientAdminEntry} from '@/lib/api/oauth-admin';

const EMPTY = '—';

export const formatDate = (value: string | number | null) => {
  if (!value) return EMPTY;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString();
};

const formatValue = (value: unknown): ReactNode => {
  if (value === null || value === undefined || value === '') return EMPTY;
  if (Array.isArray(value) && value.every((item) => typeof item !== 'object')) {
    if (value.length === 0) return EMPTY;
    return (
      <ul className="space-y-1">
        {value.map((item, index) => (
          <li key={index}>{String(item)}</li>
        ))}
      </ul>
    );
  }
  if (typeof value === 'object') {
    return <pre className="whitespace-pre-wrap break-all font-mono text-xs">{JSON.stringify(value, null, 2)}</pre>;
  }
  return String(value);
};

interface OAuthClientDetailsModalProps {
  client: OAuthClientAdminEntry | null;
  onClose: () => void;
}

export default function OAuthClientDetailsModal({client, onClose}: OAuthClientDetailsModalProps) {
  const t = useTranslations('admin.oauth');

  const renderFields = (entry: OAuthClientAdminEntry) => {
    // Typed by the entry, so a parameter added to the API type cannot be left out here.
    const known: Record<keyof OAuthClientAdminEntry, [label: string, value: ReactNode]> = {
      name: [t('columns.name'), formatValue(entry.name)],
      client_id: [t('details.client_id'), formatValue(entry.client_id)],
      client_type: [t('columns.client_type'), formatValue(entry.client_type)],
      is_dynamically_registered: [
        t('columns.origin'),
        entry.is_dynamically_registered ? t('columns.origin_dcr') : t('columns.origin_manual')
      ],
      revoked: [t('columns.status'), entry.revoked ? t('columns.status_revoked') : t('columns.status_active')],
      token_endpoint_auth_method: [t('details.token_endpoint_auth_method'), formatValue(entry.token_endpoint_auth_method)],
      grant_types: [t('details.grant_types'), formatValue(entry.grant_types)],
      scopes: [t('details.scopes'), formatValue(entry.scopes)],
      redirect_uris: [t('details.redirect_uris'), formatValue(entry.redirect_uris)],
      created_at: [t('columns.created_at'), formatDate(entry.created_at)],
      // Seconds since 1970 (RFC 7591), not milliseconds.
      client_id_issued_at: [
        t('details.client_id_issued_at'),
        formatDate(entry.client_id_issued_at && entry.client_id_issued_at * 1000)
      ]
    };
    // Whatever else the server sends is shown under its own name.
    const others = Object.entries(entry)
      .filter(([parameter]) => !(parameter in known))
      .map(([parameter, value]) => [parameter, [null, formatValue(value)]] as const);

    return [...Object.entries(known), ...others].map(([parameter, [label, value]]) => (
      <div key={parameter} className="grid grid-cols-1 gap-1 py-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] sm:gap-4">
        <dt className="min-w-0">
          {label && <span className="block text-sm text-[var(--text-secondary)]">{label}</span>}
          <code className="block break-all text-xs text-[var(--text-tertiary)]">{parameter}</code>
        </dt>
        <dd className="min-w-0 text-sm text-[var(--text-primary)] [overflow-wrap:anywhere]">{value}</dd>
      </div>
    ));
  };

  return (
    <Modal open={client !== null} title={t('details.title')} onClose={onClose}>
      {client && <dl className="-my-3 divide-y divide-[var(--border-subtle)]">{renderFields(client)}</dl>}
    </Modal>
  );
}
