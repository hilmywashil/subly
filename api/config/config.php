<?php
declare(strict_types=1);

if (isset($GLOBALS['__subly_config']) && is_array($GLOBALS['__subly_config'])) {
    return $GLOBALS['__subly_config'];
}

if (!function_exists('loadSublyEnv')) {
    /**
     * Loads key=value pairs from a local .env file if present,
     * without overwriting already-set server environment variables.
     */
    function loadSublyEnv(string $filePath): void
    {
        if (!is_file($filePath) || !is_readable($filePath)) {
            return;
        }
        $lines = file($filePath, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
        if ($lines === false) {
            return;
        }
        foreach ($lines as $line) {
            $trimmed = trim($line);
            if ($trimmed === '' || str_starts_with($trimmed, '#')) {
                continue;
            }
            $pos = strpos($trimmed, '=');
            if ($pos === false) {
                continue;
            }
            $key = trim(substr($trimmed, 0, $pos));
            $val = trim(substr($trimmed, $pos + 1));
            if ($key === '' || !preg_match('/^[A-Z0-9_]+$/', $key)) {
                continue;
            }
            if ((str_starts_with($val, '"') && str_ends_with($val, '"'))
                || (str_starts_with($val, "'") && str_ends_with($val, "'"))) {
                $val = substr($val, 1, -1);
            }
            if (getenv($key) === false && !array_key_exists($key, $_ENV)) {
                putenv("{$key}={$val}");
                $_ENV[$key] = $val;
            }
        }
    }
}

// Check optional .env files (project root, /api/.env) and optional private local override
loadSublyEnv(dirname(__DIR__, 2) . '/.env');
loadSublyEnv(dirname(__DIR__) . '/.env');

$localOverride = [];
$localConfigFile = __DIR__ . '/database.local.php';
if (is_file($localConfigFile) && is_readable($localConfigFile)) {
    $loaded = require $localConfigFile;
    if (is_array($loaded)) {
        $localOverride = $loaded;
    }
}

$GLOBALS['__subly_config'] = [
    'db' => [
        'host' => (string)(getenv('DB_HOST') ?: ($localOverride['host'] ?? '127.0.0.1')),
        'port' => (string)(getenv('DB_PORT') ?: ($localOverride['port'] ?? '3306')),
        'name' => (string)(getenv('DB_NAME') ?: ($localOverride['name'] ?? 'subly')),
        'user' => (string)(getenv('DB_USER') !== false ? getenv('DB_USER') : ($localOverride['user'] ?? '')),
        'pass' => (string)(getenv('DB_PASS') !== false ? getenv('DB_PASS') : ($localOverride['pass'] ?? '')),
        'charset' => 'utf8mb4',
    ],
    'session' => [
        'name' => 'subly_session',
        'lifetime' => (int)(getenv('SESSION_LIFETIME') ?: 60 * 60 * 24 * 7), // 7 days
        'idle_timeout' => (int)(getenv('SESSION_IDLE_TIMEOUT') ?: 60 * 60 * 24), // 24 hours
    ],
    'allowed_currencies' => ['IDR', 'USD', 'EUR', 'GBP', 'MYR'],
    'allowed_cycles' => ['weekly', 'monthly', 'quarterly', 'semi_annually', 'annually', 'custom'],
    'allowed_statuses' => ['active', 'paused', 'cancelled', 'expired'],
    'allowed_payment_statuses' => ['paid', 'pending', 'failed', 'refunded'],
    'allowed_date_formats' => ['DD MMM YYYY', 'MM/DD/YYYY', 'DD/MM/YYYY', 'YYYY-MM-DD'],
    'allowed_themes' => ['light', 'dark', 'system'],
    'allowed_periods' => ['monthly', 'yearly'],
];

return $GLOBALS['__subly_config'];
