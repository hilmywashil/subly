<?php
declare(strict_types=1);

$userId = requireAuth(true);
$config = require __DIR__ . '/../config/config.php';
$body = getJsonBody();

$name = cleanString($body['name'] ?? '', 100);
$description = cleanString($body['description'] ?? '', 255);
$logo = cleanLogo($body['logo'] ?? 'bi-grid');
$amount = isset($body['amount']) ? (float)$body['amount'] : -1;
$currency = strtoupper(cleanString($body['currency'] ?? 'IDR', 10));
$cycle = cleanString($body['billing_cycle'] ?? 'monthly', 30);
$customInterval = $cycle === 'custom' ? max(1, (int)($body['custom_interval'] ?? 30)) : null;
$startDate = cleanString($body['start_date'] ?? date('Y-m-d'), 10);
$nextPaymentDate = cleanString($body['next_payment_date'] ?? advanceBillingDate($startDate, $cycle, $customInterval), 10);
$method = cleanString($body['payment_method'] ?? 'Credit Card', 80);
$status = cleanString($body['status'] ?? 'active', 20);
$notes = cleanString($body['notes'] ?? '', 1000);
$rawCatId = $body['category_id'] ?? null;

if ($name === '') sendJson(400, false, 'Service name is required.');
if ($amount < 0) sendJson(400, false, 'Amount must be non-negative.');
if (!in_array($currency, $config['allowed_currencies'], true)) sendJson(400, false, 'Unsupported currency.');
if (!in_array($cycle, $config['allowed_cycles'], true)) sendJson(400, false, 'Invalid billing cycle.');
if (!in_array($status, $config['allowed_statuses'], true)) sendJson(400, false, 'Invalid subscription status.');
if (!isValidDateIso($startDate) || !isValidDateIso($nextPaymentDate)) sendJson(400, false, 'Invalid date format.');

$pdo = getDbConnection();
$categoryId = null;
if ($rawCatId !== null && $rawCatId !== '') {
    $catStmt = $pdo->prepare('SELECT id FROM categories WHERE id = ? AND user_id = ?');
    $catStmt->execute([(int)$rawCatId, $userId]);
    $catRow = $catStmt->fetch();
    if (!$catRow) sendJson(400, false, 'Selected category is invalid.');
    $categoryId = (int)$catRow['id'];
}

$amount = round($amount, 2);
$stmt = $pdo->prepare(
    'INSERT INTO subscriptions
     (user_id, category_id, name, description, logo, amount, currency, billing_cycle, custom_interval, start_date, next_payment_date, payment_method, status, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
);
$stmt->execute([$userId, $categoryId, $name, $description, $logo, $amount, $currency, $cycle, $customInterval, $startDate, $nextPaymentDate, $method, $status, $notes]);
$newId = (int)$pdo->lastInsertId();
logActivity($pdo, $userId, 'created', 'Subscription added', "Added {$name} ({$currency} {$amount}).");

$_GET['id'] = (string)$newId;
$responseStatus = 201;
$responseMessage = 'Subscription created successfully';
require __DIR__ . '/detail.php';
