<?php
declare(strict_types=1);

function sendJson(int $statusCode, bool $success, string $message, mixed $data = null): never
{
    http_response_code($statusCode);
    header('Content-Type: application/json; charset=utf-8');
    header('X-Content-Type-Options: nosniff');
    header('Referrer-Policy: strict-origin-when-cross-origin');
    echo json_encode([
        'success' => $success,
        'message' => $message,
        'data' => $data,
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function getJsonBody(): array
{
    $raw = file_get_contents('php://input');
    if (!$raw) {
        return [];
    }
    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : [];
}

function escapeCsvCell(mixed $value): string
{
    $str = $value === null ? '' : (string)$value;
    if ($str !== '' && in_array($str[0], ['=', '+', '-', '@', "\t", "\r"], true)) {
        $str = "'" . $str;
    }
    if (preg_match('/[",\n\r]/', $str)) {
        return '"' . str_replace('"', '""', $str) . '"';
    }
    return $str;
}
