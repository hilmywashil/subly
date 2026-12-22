<?php
declare(strict_types=1);

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    sendJson(405, false, 'Method not allowed');
}

verifySameOriginOrAbort();
startSecureSession();
$_SESSION = [];
clearSessionCookie();
session_destroy();
sendJson(200, true, 'Signed out successfully');
