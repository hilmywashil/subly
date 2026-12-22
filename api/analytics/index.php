<?php
declare(strict_types=1);

$userId = requireAuth(false);
$action = $_GET['action'] ?? 'overview';
$config = require __DIR__ . '/../config/config.php';
$pdo = getDbConnection();

seedDefaultCategoriesAndSettings($pdo, $userId);
$settingsStmt = $pdo->prepare('SELECT * FROM settings WHERE user_id = ?');
$settingsStmt->execute([$userId]);
$settings = $settingsStmt->fetch() ?: ['default_currency' => 'IDR'];

$subsStmt = $pdo->prepare(
    "SELECT s.*, COALESCE(c.name, 'Uncategorized') AS category_name,
            COALESCE(c.icon, 'bi-grid') AS category_icon,
            COALESCE(c.color, '#64748b') AS category_color
     FROM subscriptions s
     LEFT JOIN categories c ON c.id = s.category_id AND c.user_id = s.user_id
     WHERE s.user_id = ?"
);
$subsStmt->execute([$userId]);
$subs = $subsStmt->fetchAll();

$totalsByCurrency = [];
foreach ($subs as &$sub) {
    $sub['id'] = (int)$sub['id'];
    $sub['user_id'] = (int)$sub['user_id'];
    $sub['category_id'] = $sub['category_id'] !== null ? (int)$sub['category_id'] : null;
    $sub['amount'] = round((float)$sub['amount'], 2);
    $sub['custom_interval'] = $sub['custom_interval'] !== null ? (int)$sub['custom_interval'] : null;
    $monthly = normalizeMonthlyAmount($sub['amount'], $sub['billing_cycle'], $sub['custom_interval']);
    $yearly = normalizeYearlyAmount($sub['amount'], $sub['billing_cycle'], $sub['custom_interval']);
    $sub['monthly_equivalent'] = round($monthly, 2);
    $sub['yearly_equivalent'] = round($yearly, 2);

    if ($sub['status'] !== 'active') continue;
    $cur = $sub['currency'];
    if (!isset($totalsByCurrency[$cur])) {
        $totalsByCurrency[$cur] = ['currency' => $cur, 'activeCount' => 0, 'monthly' => 0.0, 'yearly' => 0.0];
    }
    $totalsByCurrency[$cur]['activeCount'] += 1;
    $totalsByCurrency[$cur]['monthly'] += $monthly;
    $totalsByCurrency[$cur]['yearly'] += $yearly;
}
unset($sub);
foreach ($totalsByCurrency as &$t) {
    $t['monthly'] = round($t['monthly'], 2);
    $t['yearly'] = round($t['yearly'], 2);
}
unset($t);

$payCurStmt = $pdo->prepare('SELECT DISTINCT currency FROM payment_history WHERE user_id = ?');
$payCurStmt->execute([$userId]);
$payCurrencies = $payCurStmt->fetchAll(PDO::FETCH_COLUMN);

$availableCurrencies = array_values(array_unique(array_merge(
    array_keys($totalsByCurrency),
    $payCurrencies ?: [],
    [$settings['default_currency']]
)));

$requested = strtoupper(cleanString($_GET['currency'] ?? '', 10));
$selectedCurrency = ($requested && in_array($requested, $config['allowed_currencies'], true))
    ? $requested
    : (isset($totalsByCurrency[$settings['default_currency']]) ? $settings['default_currency'] : (array_key_first($totalsByCurrency) ?: $settings['default_currency']));

$catBuckets = [];
foreach ($subs as $sub) {
    if ($sub['status'] !== 'active' || $sub['currency'] !== $selectedCurrency) continue;
    $key = $sub['category_id'] !== null ? (string)$sub['category_id'] : 'uncategorized';
    if (!isset($catBuckets[$key])) {
        $catBuckets[$key] = [
            'category_id' => $sub['category_id'],
            'name' => $sub['category_name'],
            'color' => $sub['category_color'],
            'icon' => $sub['category_icon'],
            'monthly' => 0.0,
            'yearly' => 0.0,
            'count' => 0,
        ];
    }
    $catBuckets[$key]['monthly'] = round($catBuckets[$key]['monthly'] + $sub['monthly_equivalent'], 2);
    $catBuckets[$key]['yearly'] = round($catBuckets[$key]['yearly'] + $sub['yearly_equivalent'], 2);
    $catBuckets[$key]['count'] += 1;
}
$breakdown = array_values($catBuckets);
usort($breakdown, fn($a, $b) => $b['monthly'] <=> $a['monthly']);

if ($action === 'categories') {
    sendJson(200, true, 'Category analytics retrieved', ['currency' => $selectedCurrency, 'breakdown' => $breakdown]);
}

$months = min(12, max(3, (int)($_GET['months'] ?? 6)));
$payStmt = $pdo->prepare(
    "SELECT payment_date, amount, currency, status FROM payment_history WHERE user_id = ? AND status = 'paid' AND currency = ?"
);
$payStmt->execute([$userId, $selectedCurrency]);
$paidRows = $payStmt->fetchAll();

$series = [];
$monthMap = [];
$now = new DateTimeImmutable('first day of this month', new DateTimeZone('UTC'));
for ($i = $months - 1; $i >= 0; $i--) {
    $m = $now->modify("-{$i} months");
    $key = $m->format('Y-m');
    $entry = ['monthKey' => $key, 'label' => $m->format('M y'), 'actual' => 0.0];
    $series[] = $entry;
    $monthMap[$key] = count($series) - 1;
}
foreach ($paidRows as $row) {
    $k = substr((string)$row['payment_date'], 0, 7);
    if (isset($monthMap[$k])) {
        $series[$monthMap[$k]]['actual'] = round($series[$monthMap[$k]]['actual'] + (float)$row['amount'], 2);
    }
}

$byService = array_values(array_filter($subs, fn($s) => $s['status'] === 'active' && $s['currency'] === $selectedCurrency));
usort($byService, fn($a, $b) => $b['monthly_equivalent'] <=> $a['monthly_equivalent']);

if ($action === 'spending') {
    sendJson(200, true, 'Spending analytics retrieved', [
        'selectedCurrency' => $selectedCurrency,
        'availableCurrencies' => $availableCurrencies,
        'totalsByCurrency' => $totalsByCurrency,
        'series' => $series,
        'byService' => $byService,
        'highestService' => $byService[0] ?? null,
    ]);
}

$today = new DateTimeImmutable('today', new DateTimeZone('UTC'));
$upcoming = [];
foreach ($subs as $sub) {
    if ($sub['status'] !== 'active') continue;
    $due = DateTimeImmutable::createFromFormat('!Y-m-d', $sub['next_payment_date'], new DateTimeZone('UTC'));
    if (!$due) continue;
    $diff = (int)$today->diff($due)->format('%r%a');
    if ($diff <= 30) {
        $sub['days_until_due'] = $diff;
        $upcoming[] = $sub;
    }
}
usort($upcoming, fn($a, $b) => $a['days_until_due'] <=> $b['days_until_due']);

$actStmt = $pdo->prepare('SELECT * FROM activity_logs WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT 10');
$actStmt->execute([$userId]);

$summary = $totalsByCurrency[$selectedCurrency] ?? ['currency' => $selectedCurrency, 'activeCount' => 0, 'monthly' => 0.0, 'yearly' => 0.0];
$summary['upcomingCount'] = count($upcoming);

sendJson(200, true, 'Dashboard overview retrieved', [
    'selectedCurrency' => $selectedCurrency,
    'availableCurrencies' => $availableCurrencies,
    'totalsByCurrency' => $totalsByCurrency,
    'totalActiveCount' => count(array_filter($subs, fn($s) => $s['status'] === 'active')),
    'totalSubscriptionCount' => count($subs),
    'summary' => $summary,
    'upcoming' => array_slice($upcoming, 0, 6),
    'categoryBreakdown' => $breakdown,
    'spendingSeries' => $series,
    'activities' => $actStmt->fetchAll(),
]);
