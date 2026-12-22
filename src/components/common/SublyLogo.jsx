const SUBLY_LOGO_SRC = '/assets/aistudio/Gemini_Generated_Image__3__5801b445.png';

export default function SublyLogo({
  size = 'md',
  showTagline = false,
  className = '',
}) {
  const sizeClass =
    size === 'lg'
      ? 'h-16 sm:h-20'
      : size === 'sm'
        ? 'h-8'
        : 'h-10';

  return (
    <div className={`inline-flex flex-col items-start gap-1 ${className}`}>
      <div className="inline-flex items-center justify-center rounded-xl transition-colors duration-200 dark:bg-white/95 dark:px-2 dark:py-1 dark:shadow-sm">
        <img
          src={SUBLY_LOGO_SRC}
          alt="Subly — Subscription Manager"
          className={`${sizeClass} w-auto max-w-full object-contain select-none`}
          draggable="false"
        />
      </div>
      {showTagline && (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          All your subscriptions, under control.
        </p>
      )}
    </div>
  );
}
