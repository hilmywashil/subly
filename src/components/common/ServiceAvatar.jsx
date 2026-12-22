import { useState } from 'react';
import { isIconClass, safeImageUrl } from '../../utils/formatters.js';

export default function ServiceAvatar({ name = '', logo = '', color = '#2563eb', size = 'md' }) {
  const [imgFailed, setImgFailed] = useState(false);

  const dims = {
    sm: 'h-8 w-8 text-sm rounded-md',
    md: 'h-10 w-10 text-base rounded-lg',
    lg: 'h-12 w-12 text-xl rounded-xl',
  }[size] || 'h-10 w-10 text-base rounded-lg';

  const imgUrl = !imgFailed ? safeImageUrl(logo) : null;

  if (imgUrl) {
    return (
      <img
        src={imgUrl}
        alt={`${name} logo`}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${dims} shrink-0 border border-slate-200 bg-white object-cover dark:border-slate-700`}
      />
    );
  }

  if (isIconClass(logo)) {
    return (
      <div
        className={`${dims} flex shrink-0 items-center justify-center border border-slate-200/80 dark:border-slate-700/80`}
        style={{ backgroundColor: `${color}15`, color }}
        aria-hidden="true"
      >
        <i className={`bi ${logo}`} />
      </div>
    );
  }

  const initial = (name || '?').trim().charAt(0).toUpperCase();
  return (
    <div
      className={`${dims} flex shrink-0 items-center justify-center font-semibold border border-slate-200/80 dark:border-slate-700/80`}
      style={{ backgroundColor: `${color}15`, color }}
      aria-hidden="true"
    >
      {initial}
    </div>
  );
}
