<?php
declare(strict_types=1);

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    sendJson(405, false, 'Method not allowed');
}

verifySameOriginOrAbort();
startSecureSession();
$body = getJsonBody();
$email = mb_strtolower(cleanString($body['email'] ?? '', 160));
$password = is_string($body['password'] ?? null) ? $body['password'] : '';

// Session-scoped login throttling
$now = time();
$bucket = $_SESSION['login_attempts'] ?? ['count' => 0, 'reset_at' => $now + 900];
if ($now > $bucket['reset_at']) {
    $bucket = ['count' => 0, 'reset_at' => $now + 900];
}
if ($bucket['count'] >= 15) {
    sendJson(429, false, 'Too many failed login attempts. Please wait a few minutes.');
}

if (!filter_var($email, FILTER_VALIDATE_EMAIL) || $password === '') {
    sendJson(400, false, 'Please enter both email and password.');
}

$pdo = getDbConnection();
$stmt = $pdo->prepare('SELECT id, name, email, password, created_at, updated_at FROM users WHERE email = ? LIMIT 1');
$stmt->execute([$email]);
$user = $stmt->fetch();

if (!$user || !password_verify($password, $user['password'])) {
    $bucket['count'] += 1;
    $_SESSION['login_attempts'] = $bucket;
    sendJson(401, false, 'Invalid email or password.');
}

unset($_SESSION['login_attempts']);
session_regenerate_id(true);
$_SESSION['user_id'] = (int)$user['id'];
$_SESSION['csrf_token'] = bin2hex(random_bytes(24));
unset($user['password']);

seedDefaultCategoriesAndSettings($pdo, (int)$user['id']);
$settingsStmt = $pdo->prepare('SELECT * FROM settings WHERE user_id = ?');
$settingsStmt->execute([(int)$user['id']]);

sendJson(200, true, 'Signed in successfully', [
    'user' => $user,
    'settings' => $settingsStmt->fetch(),
    'csrfToken' => $_SESSION['csrf_token'],
]);
