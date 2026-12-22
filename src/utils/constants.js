export const CURRENCIES = [
  { code: 'IDR', label: 'Indonesian Rupiah (IDR)', symbol: 'Rp', locale: 'id-ID', decimals: 0 },
  { code: 'USD', label: 'US Dollar (USD)', symbol: '$', locale: 'en-US', decimals: 2 },
  { code: 'EUR', label: 'Euro (EUR)', symbol: '€', locale: 'de-DE', decimals: 2 },
  { code: 'GBP', label: 'British Pound (GBP)', symbol: '£', locale: 'en-GB', decimals: 2 },
  { code: 'MYR', label: 'Malaysian Ringgit (MYR)', symbol: 'RM', locale: 'en-MY', decimals: 2 },
];

export const BILLING_CYCLES = [
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'quarterly', label: 'Quarterly' },
  { value: 'semi_annually', label: 'Semi-annually' },
  { value: 'annually', label: 'Annually' },
  { value: 'custom', label: 'Custom interval' },
];

export const SUBSCRIPTION_STATUSES = [
  { value: 'active', label: 'Active' },
  { value: 'paused', label: 'Paused' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'expired', label: 'Expired' },
];

export const PAYMENT_STATUSES = [
  { value: 'paid', label: 'Paid' },
  { value: 'pending', label: 'Pending' },
  { value: 'failed', label: 'Failed' },
  { value: 'refunded', label: 'Refunded' },
];

export const PAYMENT_METHODS = [
  'Credit Card',
  'Debit Card',
  'Bank Transfer',
  'GoPay',
  'OVO',
  'DANA',
  'ShopeePay',
  'PayPal',
  'Apple Pay',
  'Google Pay',
  'Virtual Account',
  'Other',
];

export const DATE_FORMATS = [
  { value: 'DD MMM YYYY', label: '22 Dec 2026' },
  { value: 'MM/DD/YYYY', label: '12/22/2026' },
  { value: 'DD/MM/YYYY', label: '22/12/2026' },
  { value: 'YYYY-MM-DD', label: '2026-12-22' },
];

export const DASHBOARD_PERIODS = [
  { value: 'monthly', label: 'Monthly' },
  { value: 'yearly', label: 'Yearly' },
];

export const CATEGORY_ICONS = [
  'bi-tv',
  'bi-music-note-beamed',
  'bi-lightning-charge',
  'bi-cloud',
  'bi-laptop',
  'bi-book',
  'bi-controller',
  'bi-globe2',
  'bi-grid',
  'bi-shield-check',
  'bi-camera-video',
  'bi-newspaper',
  'bi-bag',
  'bi-heart-pulse',
  'bi-briefcase',
  'bi-palette',
  'bi-cpu',
  'bi-envelope',
];

export const CATEGORY_COLORS = [
  '#2563eb',
  '#4f46e5',
  '#0ea5e9',
  '#0d9488',
  '#16a34a',
  '#d97706',
  '#ea580c',
  '#dc2626',
  '#db2777',
  '#475569',
];

export const DEFAULT_CATEGORIES = [
  { name: 'Entertainment', icon: 'bi-tv', color: '#dc2626' },
  { name: 'Music', icon: 'bi-music-note-beamed', color: '#16a34a' },
  { name: 'Productivity', icon: 'bi-lightning-charge', color: '#2563eb' },
  { name: 'Cloud Storage', icon: 'bi-cloud', color: '#0ea5e9' },
  { name: 'Software', icon: 'bi-laptop', color: '#4f46e5' },
  { name: 'Education', icon: 'bi-book', color: '#d97706' },
  { name: 'Gaming', icon: 'bi-controller', color: '#db2777' },
  { name: 'Hosting & Domain', icon: 'bi-globe2', color: '#0d9488' },
  { name: 'Other', icon: 'bi-grid', color: '#475569' },
];

export const SERVICE_TEMPLATES = [
  { name: 'Netflix', categoryName: 'Entertainment', logo: 'bi-film', amount: 186000, currency: 'IDR', billing_cycle: 'monthly', description: 'Video streaming service' },
  { name: 'Spotify', categoryName: 'Music', logo: 'bi-music-note-beamed', amount: 54990, currency: 'IDR', billing_cycle: 'monthly', description: 'Music streaming plan' },
  { name: 'YouTube Premium', categoryName: 'Entertainment', logo: 'bi-play-btn', amount: 69000, currency: 'IDR', billing_cycle: 'monthly', description: 'Ad-free video and music' },
  { name: 'Disney+', categoryName: 'Entertainment', logo: 'bi-tv', amount: 65000, currency: 'IDR', billing_cycle: 'monthly', description: 'Movies and series streaming' },
  { name: 'Google One', categoryName: 'Cloud Storage', logo: 'bi-cloud', amount: 26900, currency: 'IDR', billing_cycle: 'monthly', description: 'Cloud storage 100GB' },
  { name: 'Apple Music', categoryName: 'Music', logo: 'bi-headphones', amount: 55000, currency: 'IDR', billing_cycle: 'monthly', description: 'Lossless audio streaming' },
  { name: 'Adobe Creative Cloud', categoryName: 'Software', logo: 'bi-palette', amount: 299000, currency: 'IDR', billing_cycle: 'monthly', description: 'Design and creative suite' },
  { name: 'Microsoft 365', categoryName: 'Productivity', logo: 'bi-file-earmark-text', amount: 959999, currency: 'IDR', billing_cycle: 'annually', description: 'Office apps and OneDrive' },
  { name: 'Domain & Hosting', categoryName: 'Hosting & Domain', logo: 'bi-globe2', amount: 450000, currency: 'IDR', billing_cycle: 'annually', description: 'Shared hosting and domain renewal' },
  { name: 'Cloud VPS', categoryName: 'Hosting & Domain', logo: 'bi-hdd-stack', amount: 12, currency: 'USD', billing_cycle: 'monthly', description: 'Virtual private server' },
];
