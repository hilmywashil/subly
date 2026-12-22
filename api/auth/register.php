<?php
declare(strict_types=1);

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    sendJson(405, false, 'Method not allowed');
}

verifySameOriginOrAbort();
$body = getJsonBody();
$name = cleanString($body['name'] ?? '', 100);
$email = mb_strtolower(cleanString($body['email'] ?? '', 160));
$password = is_string($body['password'] ?? null) ? $body['password'] : '';

if (mb_strlen($name) < 2) {
    sendJson(400, false, 'Please enter your name (at least 2 characters).');
}
if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
    sendJson(400, false, 'Please enter a valid email address.');
}
if (strlen($password) < 8) {
    sendJson(400, false, 'Password must be at least 8 characters long.');
}

$pdo = getDbConnection();
$check = $pdo->prepare('SELECT id FROM users WHERE email = ? LIMIT 1');
$check->execute([$email]);
if ($check->fetch()) {
    sendJson(409, false, 'An account with this email already exists.');
}

$hash = password_hash($password, PASSWORD_DEFAULT);
$pdo->beginTransaction();
try {
    $insert = $pdo->prepare('INSERT INTO users (name, email, password) VALUES (?, ?, ?)');
    $insert->execute([$name, $email, $hash]);
    $userId = (int)$pdo->lastInsertId();

    seedDefaultCategoriesAndSettings($pdo, $userId);
    logActivity($pdo, $userId, 'created', 'Account created', 'Welcome to Subly. Your default categories are ready.');
    $pdo->commit();
} catch (Throwable $e) {
    $pdo->rollBack();
    throw $e;
}

startSecureSession();
session_regenerate_id(true);
$_SESSION['user_id'] = $userId;
$_SESSION['csrf_token'] = bin2hex(random_bytes(24));

$userStmt = $pdo->prepare('SELECT id, name, email, created_at, updated_at FROM users WHERE id = ?');
$userStmt->execute([$userId]);
$settingsStmt = $pdo->prepare('SELECT * FROM settings WHERE user_id = ?');
$settingsStmt->execute([$userId]);

sendJson(201, true, 'Account created successfully', [
    'user' => $userStmt->fetch(),
    'settings' => $settingsStmt->fetch(),
    'csrfToken' => $_SESSION['csrf_token'],
]);
