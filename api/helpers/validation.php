<?php
declare(strict_types=1);

function cleanString(mixed $value, int $maxLength = 255): string
{
    if (!is_string($value)) {
        return '';
    }
    return mb_substr(trim($value), 0, $maxLength);
}

function cleanLogo(mixed $value): string
{
    $str = cleanString($value, 500);
    if ($str === '') {
        return 'bi-grid';
    }
    if (preg_match('/^bi-[a-z0-9-]+$/', $str)) {
        return $str;
    }
    if (str_starts_with($str, 'https://') || str_starts_with($str, 'http://')) {
        return $str;
    }
    return 'bi-grid';
}

function cleanColor(mixed $value): string
{
    $str = cleanString($value, 20);
    return preg_match('/^#[0-9a-fA-F]{6}$/', $str) ? $str : '#2563eb';
}

function isValidDateIso(string $date): bool
{
    if (!preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $date, $m)) {
        return false;
    }
    return checkdate((int)$m[2], (int)$m[3], (int)$m[1]);
}

function normalizeMonthlyAmount(float $amount, string $cycle, ?int $customInterval = null): float
{
    if ($amount < 0) return 0.0;
    return match ($cycle) {
        'weekly' => ($amount * 52) / 12,
        'monthly' => $amount,
        'quarterly' => $amount / 3,
        'semi_annually' => $amount / 6,
        'annually' => $amount / 12,
        'custom' => ($amount * 365) / (max(1, $customInterval ?? 30) * 12),
        default => $amount,
    };
}

function normalizeYearlyAmount(float $amount, string $cycle, ?int $customInterval = null): float
{
    if ($amount < 0) return 0.0;
    return match ($cycle) {
        'weekly' => $amount * 52,
        'monthly' => $amount * 12,
        'quarterly' => $amount * 4,
        'semi_annually' => $amount * 2,
        'annually' => $amount,
        'custom' => ($amount * 365) / max(1, $customInterval ?? 30),
        default => $amount * 12,
    };
}

function advanceBillingDate(string $dateStr, string $cycle, ?int $customInterval = null): string
{
    $dt = DateTimeImmutable::createFromFormat('!Y-m-d', $dateStr, new DateTimeZone('UTC'));
    if (!$dt) {
        $dt = new DateTimeImmutable('today', new DateTimeZone('UTC'));
    }

    if ($cycle === 'weekly') {
        return $dt->modify('+7 days')->format('Y-m-d');
    }
    if ($cycle === 'custom') {
        $days = max(1, $customInterval ?? 30);
        return $dt->modify("+{$days} days")->format('Y-m-d');
    }

    $months = match ($cycle) {
        'monthly' => 1,
        'quarterly' => 3,
        'semi_annually' => 6,
        'annually' => 12,
        default => 1,
    };

    $year = (int)$dt->format('Y');
    $month = (int)$dt->format('n');
    $day = (int)$dt->format('j');

    $totalMonths = $year * 12 + ($month - 1) + $months;
    $newYear = intdiv($totalMonths, 12);
    $newMonth = ($totalMonths % 12) + 1;
    $firstOfTarget = DateTimeImmutable::createFromFormat('!Y-n-j', "{$newYear}-{$newMonth}-1", new DateTimeZone('UTC'));
    $maxDay = $firstOfTarget ? (int)$firstOfTarget->format('t') : 28;
    $newDay = min($day, $maxDay);

    return sprintf('%04d-%02d-%02d', $newYear, $newMonth, $newDay);
}

function logActivity(PDO $pdo, int $userId, string $type, string $title, string $description): void
{
    $stmt = $pdo->prepare(
        'INSERT INTO activity_logs (user_id, type, title, description) VALUES (?, ?, ?, ?)'
    );
    $stmt->execute([$userId, $type, cleanString($title, 120), cleanString($description, 255)]);
}

function seedDefaultCategoriesAndSettings(PDO $pdo, int $userId): void
{
    $defaults = [
        ['Entertainment', 'bi-tv', '#dc2626'],
        ['Music', 'bi-music-note-beamed', '#16a34a'],
        ['Productivity', 'bi-lightning-charge', '#2563eb'],
        ['Cloud Storage', 'bi-cloud', '#0ea5e9'],
        ['Software', 'bi-laptop', '#4f46e5'],
        ['Education', 'bi-book', '#d97706'],
        ['Gaming', 'bi-controller', '#db2777'],
        ['Hosting & Domain', 'bi-globe2', '#0d9488'],
        ['Other', 'bi-grid', '#475569'],
    ];

    $stmt = $pdo->prepare(
        'INSERT IGNORE INTO categories (user_id, name, icon, color) VALUES (?, ?, ?, ?)'
    );
    foreach ($defaults as [$name, $icon, $color]) {
        $stmt->execute([$userId, $name, $icon, $color]);
    }

    $settingsStmt = $pdo->prepare(
        'INSERT IGNORE INTO settings (user_id, default_currency, date_format, theme, dashboard_period)
         VALUES (?, ?, ?, ?, ?)'
    );
    $settingsStmt->execute([$userId, 'IDR', 'DD MMM YYYY', 'light', 'monthly']);
}
