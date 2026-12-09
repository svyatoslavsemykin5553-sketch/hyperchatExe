<?php
header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    exit;
}

$DB_HOST = 'localhost';
$DB_NAME = 'j28080118_hypermes';
$DB_USER = 'j28080118_hyperm';
$DB_PASS = 'daniilparapir009';

try {
    $pdo = new PDO(
        "mysql:host=$DB_HOST;dbname=$DB_NAME;charset=utf8mb4",
        $DB_USER,
        $DB_PASS,
        [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]
    );
} catch (Throwable $e) {
    http_response_code(500);
    echo json_encode(['ok' => false, 'error' => 'DB connection failed: ' . $e->getMessage()]);
    exit;
}

$ALLOWED = ['hg_users', 'hg_chats', 'hg_messages', 'hg_posts'];
$raw = file_get_contents('php://input');
$body = $raw ? json_decode($raw, true) : [];
$action = $_GET['action'] ?? ($body['action'] ?? 'sync');

if ($action === 'sync') {
    $res = [];
    foreach ($ALLOWED as $table) {
        if ($table === 'hg_messages' || $table === 'hg_posts') {
            $stmt = $pdo->query("SELECT id, data FROM `$table` ORDER BY ts DESC LIMIT 300");
        } else {
            $stmt = $pdo->query("SELECT id, data FROM `$table`");
        }
        $rows = [];
        while ($r = $stmt->fetch(PDO::FETCH_ASSOC)) {
            $decoded = json_decode($r['data'], true);
            if ($decoded !== null) {
                $rows[$r['id']] = $decoded;
            }
        }
        $res[$table] = $rows;
    }
    echo json_encode(['ok' => true, 'data' => $res], JSON_UNESCAPED_UNICODE);
    exit;
}

$col = $body['collection'] ?? '';
$id  = $body['id'] ?? '';
if (!in_array($col, $ALLOWED, true) || !$id) {
    http_response_code(400);
    echo json_encode(['ok' => false, 'error' => 'Invalid collection or id']);
    exit;
}

$now = (int) round(microtime(true) * 1000);

if ($action === 'set') {
    $data = $body['data'] ?? [];
    $json = json_encode($data, JSON_UNESCAPED_UNICODE);
    if ($col === 'hg_messages' || $col === 'hg_posts') {
        $ts = isset($data['timestamp']) ? (int) $data['timestamp'] : $now;
        $stmt = $pdo->prepare("REPLACE INTO `$col` (id, ts, data) VALUES (?, ?, ?)");
        $stmt->execute([$id, $ts, $json]);
    } else {
        $stmt = $pdo->prepare("REPLACE INTO `$col` (id, data, updated_at) VALUES (?, ?, ?)");
        $stmt->execute([$id, $json, $now]);
    }
    echo json_encode(['ok' => true]);
    exit;
}

if ($action === 'update') {
    $patch = $body['patch'] ?? [];
    $stmt = $pdo->prepare("SELECT data FROM `$col` WHERE id = ?");
    $stmt->execute([$id]);
    $curRaw = $stmt->fetchColumn();
    if ($curRaw !== false) {
        $cur = json_decode($curRaw, true) ?: [];
        $merged = array_merge($cur, $patch);
        $json = json_encode($merged, JSON_UNESCAPED_UNICODE);
        if ($col === 'hg_messages' || $col === 'hg_posts') {
            $ts = isset($merged['timestamp']) ? (int) $merged['timestamp'] : $now;
            $up = $pdo->prepare("UPDATE `$col` SET ts = ?, data = ? WHERE id = ?");
            $up->execute([$ts, $json, $id]);
        } else {
            $up = $pdo->prepare("UPDATE `$col` SET data = ?, updated_at = ? WHERE id = ?");
            $up->execute([$json, $now, $id]);
        }
    }
    echo json_encode(['ok' => true]);
    exit;
}

if ($action === 'delete') {
    $stmt = $pdo->prepare("DELETE FROM `$col` WHERE id = ?");
    $stmt->execute([$id]);
    echo json_encode(['ok' => true]);
    exit;
}
