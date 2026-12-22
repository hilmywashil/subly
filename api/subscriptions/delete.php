<?php
declare(strict_types=1);

$userId = requireAuth(true);
$id = isset($_GET['id']) ? (int)$_GET['id'] : 0;
$pdo = getDbConnection();

$find = $pdo->prepare('SELECT name FROM subscriptions WHERE id = ? AND user_id = ? LIMIT 1');
$find->execute([$id, $userId]);
$sub = $find->fetch();
if (!$sub) sendJson(404, false, 'Subscription not found.');

$del = $pdo->prepare('DELETE FROM subscriptions WHERE id = ? AND user_id = ?');
$del->execute([$id, $userId]);
logActivity($pdo, $userId, 'deleted', 'Subscription deleted', "Removed {$sub['name']} and its payment logs.");

sendJson(200, true, 'Subscription deleted successfully');
