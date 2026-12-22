import {
  getSubscriptionStatusLabel,
  getPaymentStatusLabel,
  getStatusTextClass,
  getStatusIcon,
} from '../../utils/formatters.js';

export default function StatusLabel({ status, type = 'subscription' }) {
  const label = type === 'payment' ? getPaymentStatusLabel(status) : getSubscriptionStatusLabel(status);
  const colorClass = getStatusTextClass(status);
  const icon = getStatusIcon(status);

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${colorClass}`}>
      <i className={`bi ${icon} text-[11px]`} aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
