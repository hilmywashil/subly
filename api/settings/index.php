<?php
declare(strict_types=1);

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$action = $_GET['action'] ?? 'profile';
$config = require __DIR__ . '/../config/config.php';
$pdo = getDbConnection();

if ($action === 'export' && $method === 'GET') {
    $userId = requireAuth(false);
    seedDefaultCategoriesAndSettings($pdo, $userId);
    $format = strtolower((string)($_GET['format'] ?? 'json'));
    $type = strtolower((string)($_GET['type'] ?? 'all'));

    if ($format === 'csv') {
        header('Content-Type: text/csv; charset=utf-8');
        if ($type === 'payments') {
            header('Content-Disposition: attachment; filename="subly-payments.csv"');
            $stmt = $pdo->prepare(
                "SELECT COALESCE(s.name, 'Deleted service') AS service, p.payment_date, p.amount, p.currency, p.payment_method, p.status, p.notes
                 FROM payment_history p LEFT JOIN subscriptions s ON s.id = p.subscription_id AND s.user_id = p.user_id
                 WHERE p.user_id = ? ORDER BY p.payment_date DESC"
            );
            $stmt->execute([$userId]);
            echo "Service,Payment Date,Amount,Currency,Method,Status,Notes\r\n";
            foreach ($stmt->fetchAll(PDO::FETCH_NUM) as $row) {
                echo implode(',', array_map('escapeCsvCell', $row)) . "\r\n";
            }
            exit;
        }
        header('Content-Disposition: attachment; filename="subly-subscriptions.csv"');
        $stmt = $pdo->prepare(
            "SELECT s.name, COALESCE(c.name, 'Uncategorized'), s.amount, s.currency, s.billing_cycle,
                    s.start_date, s.next_payment_date, s.payment_method, s.status, s.description, s.notes
             FROM subscriptions s LEFT JOIN categories c ON c.id = s.category_id AND c.user_id = s.user_id
             WHERE s.user_id = ? ORDER BY s.name ASC"
        );
        $stmt->execute([$userId]);
        echo "Name,Category,Amount,Currency,Billing Cycle,Start Date,Next Payment,Method,Status,Description,Notes\r\n";
        foreach ($stmt->fetchAll(PDO::FETCH_NUM) as $row) {
            echo implode(',', array_map('escapeCsvCell', $row)) . "\r\n";
        }
        exit;
    }

    $cats = $pdo->prepare('SELECT * FROM categories WHERE user_id = ? ORDER BY name ASC');
    $cats->execute([$userId]);

    $subs = $pdo->prepare(
        "SELECT s.*, COALESCE(c.name, 'Uncategorized') AS category_name,
                COALESCE(c.icon, 'bi-grid') AS category_icon,
                COALESCE(c.color, '#64748b') AS category_color
         FROM subscriptions s
         LEFT JOIN categories c ON c.id = s.category_id AND c.user_id = s.user_id
         WHERE s.user_id = ? ORDER BY s.name ASC"
    );
    $subs->execute([$userId]);
    $subRows = $subs->fetchAll();
    foreach ($subRows as &$sr) {
        $sr['amount'] = round((float)$sr['amount'], 2);
        $sr['custom_interval'] = $sr['custom_interval'] !== null ? (int)$sr['custom_interval'] : null;
    }
    unset($sr);

    $pays = $pdo->prepare(
        "SELECT p.*, COALESCE(s.name, 'Deleted service') AS subscription_name
         FROM payment_history p
         LEFT JOIN subscriptions s ON s.id = p.subscription_id AND s.user_id = p.user_id
         WHERE p.user_id = ? ORDER BY p.payment_date DESC"
    );
    $pays->execute([$userId]);
    $payRows = $pays->fetchAll();
    foreach ($payRows as &$pr) {
        $pr['amount'] = round((float)$pr['amount'], 2);
    }
    unset($pr);

    $sets = $pdo->prepare('SELECT * FROM settings WHERE user_id = ?');
    $sets->execute([$userId]);

    sendJson(200, true, 'Data export ready', [
        'exported_at' => gmdate('c'),
        'version' => '1.0',
        'categories' => $cats->fetchAll(),
        'subscriptions' => $subRows,
        'payments' => $payRows,
        'settings' => $sets->fetch(),
    ]);
}

if ($method === 'GET') {
    $userId = requireAuth(false);
    seedDefaultCategoriesAndSettings($pdo, $userId);
    $userStmt = $pdo->prepare('SELECT id, name, email, created_at, updated_at FROM users WHERE id = ?');
    $userStmt->execute([$userId]);
    $setStmt = $pdo->prepare('SELECT * FROM settings WHERE user_id = ?');
    $setStmt->execute([$userId]);
    sendJson(200, true, 'Settings retrieved', ['user' => $userStmt->fetch(), 'settings' => $setStmt->fetch()]);
}

$userId = requireAuth(true);
$body = getJsonBody();

if ($action === 'import' && $method === 'POST') {
    if (!isset($body['subscriptions']) || !is_array($body['subscriptions'])) {
        sendJson(400, false, 'Invalid import file format. Expected a Subly JSON export.');
    }

    $catStmt = $pdo->prepare('SELECT id, name FROM categories WHERE user_id = ?');
    $catStmt->execute([$userId]);
    $categoryNameMap = [];
    foreach ($catStmt->fetchAll() as $existingCat) {
        $categoryNameMap[mb_strtolower((string)$existingCat['name'])] = (int)$existingCat['id'];
    }

    $importedCategories = 0;
    $importedSubscriptions = 0;

    $pdo->beginTransaction();
    try {
        if (!empty($body['categories']) && is_array($body['categories'])) {
            $insCat = $pdo->prepare('INSERT INTO categories (user_id, name, icon, color) VALUES (?, ?, ?, ?)');
            foreach (array_slice($body['categories'], 0, 50) as $rawCat) {
                if (!is_array($rawCat)) continue;
                $name = cleanString($rawCat['name'] ?? '', 60);
                if (mb_strlen($name) < 2) continue;
                $key = mb_strtolower($name);
                if (!isset($categoryNameMap[$key])) {
                    $insCat->execute([
                        $userId,
                        $name,
                        cleanLogo($rawCat['icon'] ?? 'bi-grid'),
                        cleanColor($rawCat['color'] ?? '#2563eb'),
                    ]);
                    $categoryNameMap[$key] = (int)$pdo->lastInsertId();
                    $importedCategories += 1;
                }
            }
        }

        $insSub = $pdo->prepare(
            'INSERT INTO subscriptions
             (user_id, category_id, name, description, logo, amount, currency, billing_cycle, custom_interval, start_date, next_payment_date, payment_method, status, notes)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
        );
        $today = date('Y-m-d');
        foreach (array_slice($body['subscriptions'], 0, 200) as $rawSub) {
            if (!is_array($rawSub)) continue;
            $name = cleanString($rawSub['name'] ?? '', 100);
            $amount = isset($rawSub['amount']) ? round((float)$rawSub['amount'], 2) : -1;
            $currency = strtoupper(cleanString($rawSub['currency'] ?? 'IDR', 10));
            $cycle = cleanString($rawSub['billing_cycle'] ?? 'monthly', 30);
            $status = cleanString($rawSub['status'] ?? 'active', 20);
            $startDate = cleanString($rawSub['start_date'] ?? $today, 10);
            $nextPaymentDate = cleanString($rawSub['next_payment_date'] ?? $startDate, 10);

            if ($name === '' || !is_finite($amount) || $amount < 0) continue;
            if (!in_array($currency, $config['allowed_currencies'], true)
                || !in_array($cycle, $config['allowed_cycles'], true)
                || !in_array($status, $config['allowed_statuses'], true)) continue;
            if (!isValidDateIso($startDate) || !isValidDateIso($nextPaymentDate)) continue;

            $catKey = mb_strtolower(cleanString($rawSub['category_name'] ?? '', 60));
            $catId = ($catKey !== '' && isset($categoryNameMap[$catKey])) ? $categoryNameMap[$catKey] : null;
            $customInterval = $cycle === 'custom' ? max(1, (int)($rawSub['custom_interval'] ?? 30)) : null;

            $insSub->execute([
                $userId,
                $catId,
                $name,
                cleanString($rawSub['description'] ?? '', 255),
                cleanLogo($rawSub['logo'] ?? 'bi-grid'),
                $amount,
                $currency,
                $cycle,
                $customInterval,
                $startDate,
                $nextPaymentDate,
                cleanString($rawSub['payment_method'] ?? 'Credit Card', 80),
                $status,
                cleanString($rawSub['notes'] ?? '', 1000),
            ]);
            $importedSubscriptions += 1;
        }

        logActivity($pdo, $userId, 'created', 'Data imported', "Imported {$importedSubscriptions} subscriptions and {$importedCategories} categories.");
        $pdo->commit();
    } catch (Throwable $e) {
        $pdo->rollBack();
        throw $e;
    }

    sendJson(200, true, "Imported {$importedSubscriptions} subscriptions and {$importedCategories} categories.", [
        'importedSubscriptions' => $importedSubscriptions,
        'importedCategories' => $importedCategories,
    ]);
}

if ($action === 'password' && $method === 'PUT') {
    $current = is_string($body['current_password'] ?? null) ? $body['current_password'] : '';
    $next = is_string($body['new_password'] ?? null) ? $body['new_password'] : '';
    if (strlen($next) < 8) sendJson(400, false, 'New password must be at least 8 characters long.');

    $stmt = $pdo->prepare('SELECT password FROM users WHERE id = ?');
    $stmt->execute([$userId]);
    $row = $stmt->fetch();
    if (!$row || !password_verify($current, $row['password'])) {
        sendJson(400, false, 'Current password is incorrect.');
    }

    $upd = $pdo->prepare('UPDATE users SET password = ? WHERE id = ?');
    $upd->execute([password_hash($next, PASSWORD_DEFAULT), $userId]);
    sendJson(200, true, 'Password updated successfully');
}

if ($action === 'account' && $method === 'DELETE') {
    $pwd = is_string($body['password'] ?? null) ? $body['password'] : '';
    $stmt = $pdo->prepare('SELECT password FROM users WHERE id = ?');
    $stmt->execute([$userId]);
    $row = $stmt->fetch();
    if (!$row || !password_verify($pwd, $row['password'])) {
        sendJson(400, false, 'Incorrect password. Account deletion cancelled.');
    }
    $del = $pdo->prepare('DELETE FROM users WHERE id = ?');
    $del->execute([$userId]);
    $_SESSION = [];
    clearSessionCookie();
    session_destroy();
    sendJson(200, true, 'Your account and all associated data have been permanently deleted.');
}

if ($method === 'PUT') {
    seedDefaultCategoriesAndSettings($pdo, $userId);
    if (isset($body['name'])) {
        $name = cleanString($body['name'], 100);
        if (mb_strlen($name) < 2) sendJson(400, false, 'Name must be at least 2 characters.');
        $pdo->prepare('UPDATE users SET name = ? WHERE id = ?')->execute([$name, $userId]);
    }
    if (isset($body['email'])) {
        $email = mb_strtolower(cleanString($body['email'], 160));
        if (!filter_var($email, FILTER_VALIDATE_EMAIL)) sendJson(400, false, 'Invalid email address.');
        $dup = $pdo->prepare('SELECT id FROM users WHERE email = ? AND id != ?');
        $dup->execute([$email, $userId]);
        if ($dup->fetch()) sendJson(409, false, 'Email is already in use.');
        $pdo->prepare('UPDATE users SET email = ? WHERE id = ?')->execute([$email, $userId]);
    }
    $curSet = $pdo->prepare('SELECT * FROM settings WHERE user_id = ?');
    $curSet->execute([$userId]);
    $s = $curSet->fetch();

    $currency = strtoupper(cleanString($body['default_currency'] ?? $s['default_currency'], 10));
    $dateFormat = cleanString($body['date_format'] ?? $s['date_format'], 20);
    $theme = cleanString($body['theme'] ?? $s['theme'], 15);
    $period = cleanString($body['dashboard_period'] ?? $s['dashboard_period'], 15);

    if (!in_array($currency, $config['allowed_currencies'], true)
        || !in_array($dateFormat, $config['allowed_date_formats'], true)
        || !in_array($theme, $config['allowed_themes'], true)
        || !in_array($period, $config['allowed_periods'], true)) {
        sendJson(400, false, 'Invalid preference value.');
    }

    $pdo->prepare(
        'UPDATE settings SET default_currency = ?, date_format = ?, theme = ?, dashboard_period = ? WHERE user_id = ?'
    )->execute([$currency, $dateFormat, $theme, $period, $userId]);

    $userStmt = $pdo->prepare('SELECT id, name, email, created_at, updated_at FROM users WHERE id = ?');
    $userStmt->execute([$userId]);
    $setStmt = $pdo->prepare('SELECT * FROM settings WHERE user_id = ?');
    $setStmt->execute([$userId]);
    sendJson(200, true, 'Settings updated successfully', ['user' => $userStmt->fetch(), 'settings' => $setStmt->fetch()]);
}

sendJson(405, false, 'Method not allowed');
