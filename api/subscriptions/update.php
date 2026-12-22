<?php
declare(strict_types=1);

$userId = requireAuth(true);
$id = isset($_GET['id']) ? (int)$_GET['id'] : 0;
$config = require __DIR__ . '/../config/config.php';
$pdo = getDbConnection();

$existingStmt = $pdo->prepare('SELECT * FROM subscriptions WHERE id = ? AND user_id = ? LIMIT 1');
$existingStmt->execute([$id, $userId]);
$existing = $existingStmt->fetch();
if (!$existing) sendJson(404, false, 'Subscription not found.');

$body = getJsonBody();
$name = cleanString($body['name'] ?? $existing['name'], 100);
$amount = isset($body['amount']) ? (float)$body['amount'] : (float)$existing['amount'];
$currency = strtoupper(cleanString($body['currency'] ?? $existing['currency'], 10));
$cycle = cleanString($body['billing_cycle'] ?? $existing['billing_cycle'], 30);
$customInterval = $cycle === 'custom' ? max(1, (int)($body['custom_interval'] ?? $existing['custom_interval'] ?? 30)) : null;
$startDate = cleanString($body['start_date'] ?? $existing['start_date'], 10);
$nextPaymentDate = cleanString($body['next_payment_date'] ?? $existing['next_payment_date'], 10);
$status = cleanString($body['status'] ?? $existing['status'], 20);

if ($name === '' || $amount < 0) sendJson(400, false, 'Invalid service name or amount.');
if (!in_array($currency, $config['allowed_currencies'], true)) sendJson(400, false, 'Unsupported currency.');
if (!in_array($cycle, $config['allowed_cycles'], true)) sendJson(400, false, 'Invalid billing cycle.');
if (!in_array($status, $config['allowed_statuses'], true)) sendJson(400, false, 'Invalid subscription status.');
if (!isValidDateIso($startDate) || !isValidDateIso($nextPaymentDate)) sendJson(400, false, 'Invalid date format.');

$categoryId = $existing['category_id'];
if (array_key_exists('category_id', $body)) {
    if ($body['category_id'] === null || $body['category_id'] === '') {
        $categoryId = null;
    } else {
        $catStmt = $pdo->prepare('SELECT id FROM categories WHERE id = ? AND user_id = ?');
        $catStmt->execute([(int)$body['category_id'], $userId]);
        $cat = $catStmt->fetch();
        if (!$cat) sendJson(400, false, 'Selected category is invalid.');
        $categoryId = (int)$cat['id'];
    }
}

$stmt = $pdo->prepare(
    'UPDATE subscriptions
     SET category_id = ?, name = ?, description = ?, logo = ?, amount = ?, currency = ?,
         billing_cycle = ?, custom_interval = ?, start_date = ?, next_payment_date = ?,
         payment_method = ?, status = ?, notes = ?
     WHERE id = ? AND user_id = ?'
);
$stmt->execute([
    $categoryId,
    $name,
    cleanString($body['description'] ?? $existing['description'], 255),
    cleanLogo($body['logo'] ?? $existing['logo']),
    round($amount, 2),
    $currency,
    $cycle,
    $customInterval,
    $startDate,
    $nextPaymentDate,
    cleanString($body['payment_method'] ?? $existing['payment_method'], 80),
    $status,
    cleanString($body['notes'] ?? $existing['notes'], 1000),
    $id,
    $userId,
]);

if ($existing['status'] !== 'cancelled' && $status === 'cancelled') {
    logActivity($pdo, $userId, 'cancelled', 'Subscription cancelled', "Cancelled {$name}.");
} else {
    logActivity($pdo, $userId, 'updated', 'Subscription updated', "Updated details for {$name}.");
}

$_GET['id'] = (string)$id;
$responseStatus = 200;
$responseMessage = 'Subscription updated successfully';
require __DIR__ . '/detail.php';
