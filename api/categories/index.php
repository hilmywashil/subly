<?php
declare(strict_types=1);

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$id = isset($_GET['id']) ? (int)$_GET['id'] : 0;
$pdo = getDbConnection();

if ($method === 'GET') {
    $userId = requireAuth(false);
    $stmt = $pdo->prepare(
        'SELECT c.*, (SELECT COUNT(*) FROM subscriptions s WHERE s.category_id = c.id AND s.user_id = c.user_id) AS subscription_count
         FROM categories c WHERE c.user_id = ? ORDER BY c.name ASC'
    );
    $stmt->execute([$userId]);
    sendJson(200, true, 'Categories retrieved', $stmt->fetchAll());
}

$userId = requireAuth(true);
$body = getJsonBody();

if ($method === 'POST') {
    $name = cleanString($body['name'] ?? '', 60);
    $icon = cleanLogo($body['icon'] ?? 'bi-grid');
    $color = cleanColor($body['color'] ?? '#2563eb');
    if (mb_strlen($name) < 2) sendJson(400, false, 'Category name must be at least 2 characters.');

    $dup = $pdo->prepare('SELECT id FROM categories WHERE user_id = ? AND LOWER(name) = LOWER(?) LIMIT 1');
    $dup->execute([$userId, $name]);
    if ($dup->fetch()) sendJson(409, false, 'A category with this name already exists.');

    $stmt = $pdo->prepare('INSERT INTO categories (user_id, name, icon, color) VALUES (?, ?, ?, ?)');
    $stmt->execute([$userId, $name, $icon, $color]);
    logActivity($pdo, $userId, 'category', 'Category added', "Created \"{$name}\" category.");
    sendJson(201, true, 'Category created successfully', [
        'id' => (int)$pdo->lastInsertId(),
        'user_id' => $userId,
        'name' => $name,
        'icon' => $icon,
        'color' => $color,
        'subscription_count' => 0,
    ]);
}

if ($method === 'PUT' && $id > 0) {
    $find = $pdo->prepare('SELECT * FROM categories WHERE id = ? AND user_id = ? LIMIT 1');
    $find->execute([$id, $userId]);
    $cat = $find->fetch();
    if (!$cat) sendJson(404, false, 'Category not found.');

    $name = cleanString($body['name'] ?? $cat['name'], 60);
    $icon = cleanLogo($body['icon'] ?? $cat['icon']);
    $color = cleanColor($body['color'] ?? $cat['color']);
    if (mb_strlen($name) < 2) sendJson(400, false, 'Category name must be at least 2 characters.');

    $dup = $pdo->prepare('SELECT id FROM categories WHERE user_id = ? AND id != ? AND LOWER(name) = LOWER(?) LIMIT 1');
    $dup->execute([$userId, $id, $name]);
    if ($dup->fetch()) sendJson(409, false, 'Another category with this name already exists.');

    $upd = $pdo->prepare('UPDATE categories SET name = ?, icon = ?, color = ? WHERE id = ? AND user_id = ?');
    $upd->execute([$name, $icon, $color, $id, $userId]);

    $ret = $pdo->prepare(
        'SELECT c.*, (SELECT COUNT(*) FROM subscriptions s WHERE s.category_id = c.id AND s.user_id = c.user_id) AS subscription_count
         FROM categories c WHERE c.id = ? AND c.user_id = ? LIMIT 1'
    );
    $ret->execute([$id, $userId]);
    sendJson(200, true, 'Category updated successfully', $ret->fetch());
}

if ($method === 'DELETE' && $id > 0) {
    $find = $pdo->prepare('SELECT name FROM categories WHERE id = ? AND user_id = ? LIMIT 1');
    $find->execute([$id, $userId]);
    $cat = $find->fetch();
    if (!$cat) sendJson(404, false, 'Category not found.');

    $del = $pdo->prepare('DELETE FROM categories WHERE id = ? AND user_id = ?');
    $del->execute([$id, $userId]);
    logActivity($pdo, $userId, 'deleted', 'Category removed', "Deleted \"{$cat['name']}\" category.");
    sendJson(200, true, 'Category deleted successfully');
}

sendJson(405, false, 'Method not allowed');
