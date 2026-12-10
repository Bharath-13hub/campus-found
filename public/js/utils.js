export const RECOVERY_STEPS = [
  { key: 'reported', label: 'Reported' },
  { key: 'possible_match', label: 'Possible Match' },
  { key: 'claim_submitted', label: 'Claim Submitted' },
  { key: 'verification_pending', label: 'Verification Pending' },
  { key: 'ready_for_return', label: 'Ready for Return' },
  { key: 'recovered', label: 'Recovered' }
];

export function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatDate(isoOrDate) {
  if (!isoOrDate) return '—';
  const d = new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) return escapeHtml(isoOrDate);
  return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

export function formatDateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return escapeHtml(iso);
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  });
}

export function formatStatusLabel(status = 'reported') {
  return String(status)
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function statusBadgeClass(status) {
  switch (status) {
    case 'recovered':
      return 'badge-success';
    case 'ready_for_return':
      return 'badge-found';
    case 'possible_match':
      return 'badge-info';
    case 'claim_submitted':
    case 'verification_pending':
      return 'badge-warn';
    case 'rejected':
    case 'archived':
      return 'badge-danger';
    default:
      return 'badge-neutral';
  }
}

export function todayIsoDate() {
  return new Date().toISOString().slice(0, 10);
}
