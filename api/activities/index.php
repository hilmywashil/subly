<?php
declare(strict_types=1);

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') {
    sendJson(405, false, 'Method not allowed');
}

$userId = requireAuth(false);
$limit = min(100, max(1, (int)($_GET['limit'] ?? 20)));
$pdo = getDbConnection();

$stmt = $pdo->prepare(
    'SELECT id, user_id, type, title, description, created_at
     FROM activity_logs
     WHERE user_id = ?
     ORDER BY created_at DESC, id DESC
     LIMIT ?'
);
$stmt->bindValue(1, $userId, PDO::PARAM_INT);
$stmt->bindValue(2, $limit, PDO::PARAM_INT);
$stmt->execute();

$rows = $stmt->fetchAll();
foreach ($rows as &$row) {
    $row['id'] = (int)$row['id'];
    $row['user_id'] = (int)$row['user_id'];
}
unset($row);

sendJson(200, true, 'Activities retrieved', $rows);
