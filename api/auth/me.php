<?php
declare(strict_types=1);

$userId = requireAuth(false);
$pdo = getDbConnection();
seedDefaultCategoriesAndSettings($pdo, $userId);

$userStmt = $pdo->prepare('SELECT id, name, email, created_at, updated_at FROM users WHERE id = ?');
$userStmt->execute([$userId]);
$user = $userStmt->fetch();
if (!$user) {
    sendJson(401, false, 'Not authenticated');
}

$settingsStmt = $pdo->prepare('SELECT * FROM settings WHERE user_id = ?');
$settingsStmt->execute([$userId]);

sendJson(200, true, 'Authenticated', [
    'user' => $user,
    'settings' => $settingsStmt->fetch(),
    'csrfToken' => getCsrfToken(),
]);
