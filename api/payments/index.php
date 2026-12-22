<?php
declare(strict_types=1);

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$id = isset($_GET['id']) ? (int)$_GET['id'] : 0;
$config = require __DIR__ . '/../config/config.php';
$pdo = getDbConnection();

if ($method === 'GET') {
    $userId = requireAuth(false);
    $sql = "SELECT p.*, COALESCE(s.name, 'Deleted service') AS subscription_name,
                   COALESCE(s.logo, 'bi-receipt') AS subscription_logo
            FROM payment_history p
            LEFT JOIN subscriptions s ON s.id = p.subscription_id AND s.user_id = p.user_id
            WHERE p.user_id = ?";
    $params = [$userId];

    if (!empty($_GET['search'])) {
        $q = '%' . cleanString($_GET['search'], 100) . '%';
        $sql .= " AND (COALESCE(s.name, 'Deleted service') LIKE ? OR p.payment_method LIKE ? OR p.notes LIKE ?)";
        $params[] = $q;
        $params[] = $q;
        $params[] = $q;
    }
    if (!empty($_GET['subscription_id']) && ctype_digit((string)$_GET['subscription_id'])) {
        $sql .= ' AND p.subscription_id = ?';
        $params[] = (int)$_GET['subscription_id'];
    }
    if (!empty($_GET['date_from']) && isValidDateIso((string)$_GET['date_from'])) {
        $sql .= ' AND p.payment_date >= ?';
        $params[] = $_GET['date_from'];
    }
    if (!empty($_GET['date_to']) && isValidDateIso((string)$_GET['date_to'])) {
        $sql .= ' AND p.payment_date <= ?';
        $params[] = $_GET['date_to'];
    }
    if (!empty($_GET['status']) && in_array($_GET['status'], $config['allowed_payment_statuses'], true)) {
        $sql .= ' AND p.status = ?';
        $params[] = $_GET['status'];
    }

    $sort = cleanString($_GET['sort'] ?? 'payment_date', 20);
    $order = (($_GET['order'] ?? 'desc') === 'asc') ? 'ASC' : 'DESC';
    $sortCol = match ($sort) {
        'amount' => 'p.amount',
        'subscription' => 'subscription_name',
        default => 'p.payment_date',
    };
    $sql .= " ORDER BY {$sortCol} {$order}, p.id DESC";

    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    $rows = $stmt->fetchAll();
    foreach ($rows as &$row) {
        $row['id'] = (int)$row['id'];
        $row['user_id'] = (int)$row['user_id'];
        $row['subscription_id'] = (int)$row['subscription_id'];
        $row['amount'] = round((float)$row['amount'], 2);
    }
    unset($row);

    sendJson(200, true, 'Payments retrieved', $rows);
}

$userId = requireAuth(true);
$body = getJsonBody();

if ($method === 'POST') {
    $subId = (int)($body['subscription_id'] ?? 0);
    $subStmt = $pdo->prepare('SELECT * FROM subscriptions WHERE id = ? AND user_id = ? LIMIT 1');
    $subStmt->execute([$subId, $userId]);
    $sub = $subStmt->fetch();
    if (!$sub) sendJson(404, false, 'Referenced subscription not found.');

    $amount = isset($body['amount']) ? round((float)$body['amount'], 2) : round((float)$sub['amount'], 2);
    $currency = strtoupper(cleanString($body['currency'] ?? $sub['currency'], 10));
    $paymentDate = cleanString($body['payment_date'] ?? date('Y-m-d'), 10);
    $methodName = cleanString($body['payment_method'] ?? $sub['payment_method'], 80);
    $status = cleanString($body['status'] ?? 'paid', 20);
    $notes = cleanString($body['notes'] ?? '', 500);
    $advance = ($body['advance_next_date'] ?? true) !== false;

    if (!is_finite($amount) || $amount < 0 || !in_array($currency, $config['allowed_currencies'], true) || !isValidDateIso($paymentDate) || !in_array($status, $config['allowed_payment_statuses'], true)) {
        sendJson(400, false, 'Invalid payment fields.');
    }

    $pdo->beginTransaction();
    try {
        $ins = $pdo->prepare(
            'INSERT INTO payment_history (user_id, subscription_id, amount, currency, payment_date, payment_method, status, notes)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
        );
        $ins->execute([$userId, $subId, $amount, $currency, $paymentDate, $methodName, $status, $notes]);
        $payId = (int)$pdo->lastInsertId();

        if ($advance && $status === 'paid') {
            $nextDate = advanceBillingDate($sub['next_payment_date'] ?: $paymentDate, $sub['billing_cycle'], $sub['custom_interval'] ? (int)$sub['custom_interval'] : null);
            $upd = $pdo->prepare('UPDATE subscriptions SET next_payment_date = ? WHERE id = ? AND user_id = ?');
            $upd->execute([$nextDate, $subId, $userId]);
        }

        logActivity($pdo, $userId, 'paid', 'Payment recorded', "Recorded {$currency} {$amount} for {$sub['name']}.");
        $pdo->commit();
    } catch (Throwable $e) {
        $pdo->rollBack();
        throw $e;
    }

    $payFetch = $pdo->prepare(
        "SELECT p.*, COALESCE(s.name, 'Deleted service') AS subscription_name, COALESCE(s.logo, 'bi-receipt') AS subscription_logo
         FROM payment_history p LEFT JOIN subscriptions s ON s.id = p.subscription_id AND s.user_id = p.user_id
         WHERE p.id = ? AND p.user_id = ? LIMIT 1"
    );
    $payFetch->execute([$payId, $userId]);
    $savedPay = $payFetch->fetch();
    if ($savedPay) {
        $savedPay['id'] = (int)$savedPay['id'];
        $savedPay['user_id'] = (int)$savedPay['user_id'];
        $savedPay['subscription_id'] = (int)$savedPay['subscription_id'];
        $savedPay['amount'] = round((float)$savedPay['amount'], 2);
    }

    $subFetch = $pdo->prepare(
        "SELECT s.*, COALESCE(c.name, 'Uncategorized') AS category_name,
                COALESCE(c.icon, 'bi-grid') AS category_icon,
                COALESCE(c.color, '#64748b') AS category_color
         FROM subscriptions s LEFT JOIN categories c ON c.id = s.category_id AND c.user_id = s.user_id
         WHERE s.id = ? AND s.user_id = ? LIMIT 1"
    );
    $subFetch->execute([$subId, $userId]);
    $updatedSub = $subFetch->fetch();
    if ($updatedSub) {
        $updatedSub['id'] = (int)$updatedSub['id'];
        $updatedSub['user_id'] = (int)$updatedSub['user_id'];
        $updatedSub['category_id'] = $updatedSub['category_id'] !== null ? (int)$updatedSub['category_id'] : null;
        $updatedSub['amount'] = round((float)$updatedSub['amount'], 2);
        $updatedSub['custom_interval'] = $updatedSub['custom_interval'] !== null ? (int)$updatedSub['custom_interval'] : null;
        $updatedSub['monthly_equivalent'] = round(normalizeMonthlyAmount($updatedSub['amount'], $updatedSub['billing_cycle'], $updatedSub['custom_interval']), 2);
        $updatedSub['yearly_equivalent'] = round(normalizeYearlyAmount($updatedSub['amount'], $updatedSub['billing_cycle'], $updatedSub['custom_interval']), 2);
    }

    sendJson(201, true, 'Payment recorded successfully', [
        'payment' => $savedPay,
        'subscription' => $updatedSub,
    ]);
}

if ($method === 'PUT' && $id > 0) {
    $find = $pdo->prepare('SELECT * FROM payment_history WHERE id = ? AND user_id = ? LIMIT 1');
    $find->execute([$id, $userId]);
    $pay = $find->fetch();
    if (!$pay) sendJson(404, false, 'Payment record not found.');

    $amount = isset($body['amount']) ? round((float)$body['amount'], 2) : round((float)$pay['amount'], 2);
    $currency = strtoupper(cleanString($body['currency'] ?? $pay['currency'], 10));
    $paymentDate = cleanString($body['payment_date'] ?? $pay['payment_date'], 10);
    $status = cleanString($body['status'] ?? $pay['status'], 20);
    if (!is_finite($amount) || $amount < 0 || !in_array($currency, $config['allowed_currencies'], true) || !isValidDateIso($paymentDate) || !in_array($status, $config['allowed_payment_statuses'], true)) {
        sendJson(400, false, 'Invalid payment fields.');
    }

    $upd = $pdo->prepare(
        'UPDATE payment_history SET amount = ?, currency = ?, payment_date = ?, payment_method = ?, status = ?, notes = ?
         WHERE id = ? AND user_id = ?'
    );
    $upd->execute([
        $amount,
        $currency,
        $paymentDate,
        cleanString($body['payment_method'] ?? $pay['payment_method'], 80),
        $status,
        cleanString($body['notes'] ?? $pay['notes'], 500),
        $id,
        $userId,
    ]);

    $payFetch = $pdo->prepare(
        "SELECT p.*, COALESCE(s.name, 'Deleted service') AS subscription_name, COALESCE(s.logo, 'bi-receipt') AS subscription_logo
         FROM payment_history p LEFT JOIN subscriptions s ON s.id = p.subscription_id AND s.user_id = p.user_id
         WHERE p.id = ? AND p.user_id = ? LIMIT 1"
    );
    $payFetch->execute([$id, $userId]);
    $updated = $payFetch->fetch();
    if ($updated) {
        $updated['id'] = (int)$updated['id'];
        $updated['user_id'] = (int)$updated['user_id'];
        $updated['subscription_id'] = (int)$updated['subscription_id'];
        $updated['amount'] = round((float)$updated['amount'], 2);
    }

    sendJson(200, true, 'Payment updated successfully', $updated);
}

if ($method === 'DELETE' && $id > 0) {
    $del = $pdo->prepare('DELETE FROM payment_history WHERE id = ? AND user_id = ?');
    $del->execute([$id, $userId]);
    if ($del->rowCount() === 0) sendJson(404, false, 'Payment record not found.');
    sendJson(200, true, 'Payment record deleted');
}

sendJson(405, false, 'Method not allowed');
