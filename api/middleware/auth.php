<?php
declare(strict_types=1);

require_once __DIR__ . '/../helpers/response.php';

function isHttpsRequest(): bool
{
    return (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
}

function startSecureSession(): void
{
    if (session_status() === PHP_SESSION_ACTIVE) {
        return;
    }
    $config = require __DIR__ . '/../config/config.php';

    session_name($config['session']['name']);
    session_set_cookie_params([
        'lifetime' => $config['session']['lifetime'],
        'path' => '/',
        'secure' => isHttpsRequest(),
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
    session_start();

    $now = time();
    if (isset($_SESSION['last_activity']) && ($now - (int)$_SESSION['last_activity']) > $config['session']['idle_timeout']) {
        $_SESSION = [];
        session_destroy();
        session_start();
    }
    $_SESSION['last_activity'] = $now;

    if (empty($_SESSION['csrf_token'])) {
        $_SESSION['csrf_token'] = bin2hex(random_bytes(24));
    }
}

function clearSessionCookie(): void
{
    if (ini_get('session.use_cookies')) {
        $params = session_get_cookie_params();
        setcookie(session_name(), '', [
            'expires' => time() - 42000,
            'path' => $params['path'] ?: '/',
            'domain' => $params['domain'] ?: '',
            'secure' => (bool)$params['secure'],
            'httponly' => true,
            'samesite' => 'Lax',
        ]);
    }
}

function verifySameOriginOrAbort(): void
{
    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
    $host = $_SERVER['HTTP_X_FORWARDED_HOST'] ?? ($_SERVER['HTTP_HOST'] ?? '');
    if ($origin !== '' && $host !== '') {
        $originHost = parse_url($origin, PHP_URL_HOST);
        $originPort = parse_url($origin, PHP_URL_PORT);
        $originHostPort = $originPort ? "{$originHost}:{$originPort}" : (string)$originHost;
        $expectedHost = trim(explode(',', $host)[0]);
        if ($originHostPort === '' || !hash_equals(strtolower($expectedHost), strtolower($originHostPort))) {
            sendJson(403, false, 'Request origin not allowed.');
        }
    }
}

function getCsrfToken(): string
{
    startSecureSession();
    return (string)($_SESSION['csrf_token'] ?? '');
}

function verifyCsrfOrAbort(): void
{
    startSecureSession();
    verifySameOriginOrAbort();
    $headerToken = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
    $sessionToken = $_SESSION['csrf_token'] ?? '';
    if (!$sessionToken || !$headerToken || !hash_equals((string)$sessionToken, (string)$headerToken)) {
        sendJson(403, false, 'Invalid CSRF token. Please refresh the page.');
    }
}

function requireAuth(bool $checkCsrf = false): int
{
    startSecureSession();
    $userId = $_SESSION['user_id'] ?? null;
    if (!$userId) {
        sendJson(401, false, 'Authentication required. Please sign in.');
    }
    if ($checkCsrf) {
        verifyCsrfOrAbort();
    }
    return (int)$userId;
}
