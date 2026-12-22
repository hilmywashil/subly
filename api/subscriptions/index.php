<?php
declare(strict_types=1);

$userId = requireAuth(false);
$config = require __DIR__ . '/../config/config.php';
$pdo = getDbConnection();

$sql = "SELECT s.*, COALESCE(c.name, 'Uncategorized') AS category_name,
               COALESCE(c.icon, 'bi-grid') AS category_icon,
               COALESCE(c.color, '#64748b') AS category_color
        FROM subscriptions s
        LEFT JOIN categories c ON c.id = s.category_id AND c.user_id = s.user_id
        WHERE s.user_id = ?";
$params = [$userId];

if (!empty($_GET['search'])) {
    $q = '%' . cleanString($_GET['search'], 100) . '%';
    $sql .= " AND (s.name LIKE ? OR s.description LIKE ? OR COALESCE(c.name, 'Uncategorized') LIKE ?)";
    $params[] = $q;
    $params[] = $q;
    $params[] = $q;
}
if (!empty($_GET['category_id'])) {
    if ($_GET['category_id'] === 'uncategorized') {
        $sql .= ' AND s.category_id IS NULL';
    } elseif (ctype_digit((string)$_GET['category_id'])) {
        $sql .= ' AND s.category_id = ?';
        $params[] = (int)$_GET['category_id'];
    }
}
if (!empty($_GET['status']) && in_array($_GET['status'], $config['allowed_statuses'], true)) {
    $sql .= ' AND s.status = ?';
    $params[] = $_GET['status'];
}
if (!empty($_GET['currency'])) {
    $cur = strtoupper(cleanString($_GET['currency'], 10));
    if (in_array($cur, $config['allowed_currencies'], true)) {
        $sql .= ' AND s.currency = ?';
        $params[] = $cur;
    }
}

$sort = cleanString($_GET['sort'] ?? 'next_payment_date', 30);
$order = (($_GET['order'] ?? 'asc') === 'desc') ? 'DESC' : 'ASC';

if ($sort !== 'monthly') {
    $sortCol = match ($sort) {
        'name' => 's.name',
        'amount' => 's.amount',
        default => 's.next_payment_date',
    };
    $sql .= " ORDER BY {$sortCol} {$order}";
}

$stmt = $pdo->prepare($sql);
$stmt->execute($params);
$rows = $stmt->fetchAll();

foreach ($rows as &$row) {
    $row['id'] = (int)$row['id'];
    $row['user_id'] = (int)$row['user_id'];
    $row['category_id'] = $row['category_id'] !== null ? (int)$row['category_id'] : null;
    $row['amount'] = round((float)$row['amount'], 2);
    $row['custom_interval'] = $row['custom_interval'] !== null ? (int)$row['custom_interval'] : null;
    $row['monthly_equivalent'] = round(normalizeMonthlyAmount($row['amount'], $row['billing_cycle'], $row['custom_interval']), 2);
    $row['yearly_equivalent'] = round(normalizeYearlyAmount($row['amount'], $row['billing_cycle'], $row['custom_interval']), 2);
}
unset($row);

if ($sort === 'monthly') {
    $dir = $order === 'DESC' ? -1 : 1;
    usort($rows, fn($a, $b) => ($a['monthly_equivalent'] <=> $b['monthly_equivalent']) * $dir);
}

sendJson(200, true, 'Subscriptions retrieved', $rows);
