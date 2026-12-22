<?php
declare(strict_types=1);

$userId = requireAuth(false);
$id = isset($_GET['id']) ? (int)$_GET['id'] : 0;
$pdo = getDbConnection();

$stmt = $pdo->prepare(
    "SELECT s.*, COALESCE(c.name, 'Uncategorized') AS category_name,
            COALESCE(c.icon, 'bi-grid') AS category_icon,
            COALESCE(c.color, '#64748b') AS category_color
     FROM subscriptions s
     LEFT JOIN categories c ON c.id = s.category_id AND c.user_id = s.user_id
     WHERE s.id = ? AND s.user_id = ? LIMIT 1"
);
$stmt->execute([$id, $userId]);
$sub = $stmt->fetch();
if (!$sub) {
    sendJson(404, false, 'Subscription not found.');
}

$payStmt = $pdo->prepare(
    'SELECT * FROM payment_history WHERE subscription_id = ? AND user_id = ? ORDER BY payment_date DESC, id DESC'
);
$payStmt->execute([$id, $userId]);
$payments = $payStmt->fetchAll();
foreach ($payments as &$p) {
    $p['id'] = (int)$p['id'];
    $p['user_id'] = (int)$p['user_id'];
    $p['subscription_id'] = (int)$p['subscription_id'];
    $p['amount'] = round((float)$p['amount'], 2);
}
unset($p);

$sub['id'] = (int)$sub['id'];
$sub['user_id'] = (int)$sub['user_id'];
$sub['category_id'] = $sub['category_id'] !== null ? (int)$sub['category_id'] : null;
$sub['amount'] = round((float)$sub['amount'], 2);
$sub['custom_interval'] = $sub['custom_interval'] !== null ? (int)$sub['custom_interval'] : null;
$sub['monthly_equivalent'] = round(normalizeMonthlyAmount($sub['amount'], $sub['billing_cycle'], $sub['custom_interval']), 2);
$sub['yearly_equivalent'] = round(normalizeYearlyAmount($sub['amount'], $sub['billing_cycle'], $sub['custom_interval']), 2);
$sub['payments'] = $payments;

$status = isset($responseStatus) ? (int)$responseStatus : 200;
$message = isset($responseMessage) ? (string)$responseMessage : 'Subscription retrieved';
sendJson($status, true, $message, $sub);
