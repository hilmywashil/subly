<?php
declare(strict_types=1);

error_reporting(E_ALL);
ini_set('display_errors', '0');

$uriPath = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';

// When run via PHP built-in server (`php -S 127.0.0.1:8000 api/index.php`),
// let non-/api requests fall through to static files if present.
if (php_sapi_name() === 'cli-server' && !preg_match('#^/api(/|$)#', $uriPath)) {
    return false;
}

require_once __DIR__ . '/helpers/response.php';
require_once __DIR__ . '/helpers/validation.php';
require_once __DIR__ . '/config/database.php';
require_once __DIR__ . '/middleware/auth.php';

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$route = preg_replace('#^/api/?#', '', $uriPath);
$route = trim((string)$route, '/');
$segments = $route === '' ? [] : explode('/', $route);

try {
    $resource = $segments[0] ?? '';
    $sub = $segments[1] ?? null;

    if ($resource === 'auth') {
        switch ($sub) {
            case 'register': require __DIR__ . '/auth/register.php'; break;
            case 'login': require __DIR__ . '/auth/login.php'; break;
            case 'logout': require __DIR__ . '/auth/logout.php'; break;
            case 'me': require __DIR__ . '/auth/me.php'; break;
            default: sendJson(404, false, 'Auth endpoint not found');
        }
    } elseif ($resource === 'subscriptions') {
        if ($sub !== null && ctype_digit($sub)) {
            $_GET['id'] = $sub;
            if ($method === 'GET') require __DIR__ . '/subscriptions/detail.php';
            elseif ($method === 'PUT') require __DIR__ . '/subscriptions/update.php';
            elseif ($method === 'DELETE') require __DIR__ . '/subscriptions/delete.php';
            else sendJson(405, false, 'Method not allowed');
        } elseif ($method === 'GET') {
            require __DIR__ . '/subscriptions/index.php';
        } elseif ($method === 'POST') {
            require __DIR__ . '/subscriptions/create.php';
        } else {
            sendJson(405, false, 'Method not allowed');
        }
    } elseif ($resource === 'categories') {
        if ($sub !== null && ctype_digit($sub)) {
            $_GET['id'] = $sub;
        }
        require __DIR__ . '/categories/index.php';
    } elseif ($resource === 'payments') {
        if ($sub !== null && ctype_digit($sub)) {
            $_GET['id'] = $sub;
        }
        require __DIR__ . '/payments/index.php';
    } elseif ($resource === 'analytics') {
        $_GET['action'] = $sub ?: 'overview';
        require __DIR__ . '/analytics/index.php';
    } elseif ($resource === 'activities') {
        require __DIR__ . '/activities/index.php';
    } elseif ($resource === 'settings') {
        $_GET['action'] = $sub ?: 'profile';
        require __DIR__ . '/settings/index.php';
    } else {
        sendJson(404, false, 'API endpoint not found');
    }
} catch (Throwable $e) {
    error_log('[Subly API] ' . $e->getMessage());
    sendJson(500, false, 'An unexpected server error occurred. Please try again.');
}
