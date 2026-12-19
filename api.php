






<?php
header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: DENY');

$allowedOrigins = [
    'https://hypermes.space',
    'https://www.hypermes.space',
    'http://localhost',
    'https://localhost',
    'capacitor://localhost',
    'null' // HTML, открытый локально из приложения (file://)
];
$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
if (in_array($origin, $allowedOrigins, true)) {
    header("Access-Control-Allow-Origin: $origin");
} else {
    header('Access-Control-Allow-Origin: https://hypermes.space');
}
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, X-HG-User, X-HG-Token');
header('Access-Control-Max-Age: 86400'); // браузер кэширует preflight — на мобильной сети вдвое меньше запросов
header('Vary: Origin');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    exit;
}

// Рекомендуется вынести в переменные окружения хостинга
// секреты лежат вне public_html
$CFG = require dirname(__DIR__) . '/hg_config.php';
$DB_HOST = $CFG['db_host']; $DB_NAME = $CFG['db_name']; $DB_USER = $CFG['db_user']; $DB_PASS = $CFG['db_pass'];
$APP_SECRET = $CFG['app_secret'];

$pdo = null;
for ($hgTry = 0; $hgTry < 3 && $pdo === null; $hgTry++) {
    try {
        $pdo = new PDO(
            "mysql:host=$DB_HOST;dbname=$DB_NAME;charset=utf8mb4",
            $DB_USER,
            $DB_PASS,
            [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_TIMEOUT => 5]
        );
    } catch (Throwable $e) {
        $pdo = null;
        if ($hgTry < 2) usleep(250000 * ($hgTry + 1)); // кратковременный лимит соединений хостинга — пробуем ещё раз
    }
}
if ($pdo === null) {
    http_response_code(503);
    header('Retry-After: 2');
    echo json_encode(['ok' => false, 'error' => 'Сервер перегружен, повторите через пару секунд']);
    exit;
}

$ALLOWED = ['hg_users', 'hg_chats', 'hg_messages', 'hg_posts'];
$ADMIN_IDS = ['hypermes', 'danya', 'hyperchat', 'hypergram'];

$raw = file_get_contents('php://input');
$body = $raw ? (json_decode($raw, true) ?: []) : [];
$action = $_GET['action'] ?? ($body['action'] ?? 'sync');

$reqToken = trim((string)($_SERVER['HTTP_X_HG_TOKEN'] ?? ($body['token'] ?? '')));

$pdo->exec("CREATE TABLE IF NOT EXISTS hg_sessions (token_hash CHAR(64) PRIMARY KEY, user_id VARCHAR(100) NOT NULL, reg_email VARCHAR(120) NOT NULL, expires_at BIGINT NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
$pdo->exec("CREATE TABLE IF NOT EXISTS hg_otp (email_hash CHAR(64) PRIMARY KEY, code_hash VARCHAR(64) NOT NULL, attempts INT NOT NULL, sent_at BIGINT NOT NULL, ip VARCHAR(45) NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
function hg_new_session(PDO $pdo, string $uid, string $regEmail = ''): string {
    $t = bin2hex(random_bytes(32));
    $pdo->prepare('INSERT INTO hg_sessions VALUES (?, ?, ?, ?)')->execute([hash('sha256', $t), $uid, $regEmail, time() + 30 * 86400]);
    return $t;
}
function hg_session(PDO $pdo, string $t): ?array {
    if ($t === '') return null;
    $h = hash('sha256', $t);
    $pdo->prepare('UPDATE hg_sessions SET expires_at = ? WHERE token_hash = ? AND expires_at > ? AND expires_at < ?')
        ->execute([time() + 30 * 86400, $h, time(), time() + 29 * 86400]);
    $s = $pdo->prepare('SELECT user_id, reg_email FROM hg_sessions WHERE token_hash = ? AND expires_at > ?');
    $s->execute([hash('sha256', $t), time()]);
    return $s->fetch(PDO::FETCH_ASSOC) ?: null;
}

// ---------- PREMIUM: лимиты и проверки ----------
const HG_FREE = ['folders' => 2, 'templates' => 3, 'pins' => 3];
const HG_PREM = ['folders' => 20, 'templates' => 50, 'pins' => 20];
function hg_is_premium(?array $u): bool {
    $b = $u['badges'] ?? [];
    return !empty($b['premium']) && (empty($b['premiumUntil']) || (int)$b['premiumUntil'] > time() * 1000);
}
// анимированный аватар (gif / animated webp / apng) — только для Premium
function hg_is_animated(string $url): bool {
    if (!preg_match('~^data:image/(gif|webp|apng|png);base64,~i', $url, $m)) return false;
    $t = strtolower($m[1]);
    if ($t === 'gif') return true;
    $b = (string)base64_decode(substr($url, strpos($url, ',') + 1, 8000));
    if ($t === 'webp') return strpos($b, 'ANIM') !== false;
    return strpos($b, 'acTL') !== false;
}
function hg_kv_get(PDO $pdo, string $k, $def) {
    $s = $pdo->prepare('SELECT vv FROM hg_kv WHERE kk = ?'); $s->execute([$k]); $v = $s->fetchColumn();
    if ($v === false) return $def;
    $d = json_decode($v, true);
    return $d === null ? $def : $d;
}
function hg_kv_set(PDO $pdo, string $k, $v) {
    $pdo->prepare('REPLACE INTO hg_kv (kk, vv) VALUES (?, ?)')->execute([$k, json_encode($v, JSON_UNESCAPED_UNICODE)]);
}
function hg_premium_cfg(PDO $pdo): array {
    $def = ['plans' => [
        ['key' => 'm1', 'title' => '1 месяц', 'days' => 30, 'price' => ''],
        ['key' => 'm3', 'title' => '3 месяца', 'days' => 90, 'price' => ''],
        ['key' => 'y1', 'title' => '1 год', 'days' => 365, 'price' => '']
    ], 'payText' => ''];
    $c = hg_kv_get($pdo, 'premium_cfg', $def);
    return (is_array($c) && !empty($c['plans'])) ? $c : $def;
}
// самоуничтожающиеся сообщения: колонка destroy_at + удаление просроченных
function hg_ensure_destroy_col(PDO $pdo) {
    try {
        if (!$pdo->query("SHOW COLUMNS FROM hg_messages LIKE 'destroy_at'")->fetch())
            $pdo->exec('ALTER TABLE hg_messages ADD COLUMN destroy_at BIGINT NULL, ADD INDEX idx_destroy (destroy_at)');
    } catch (Throwable $e) {}
}
function hg_purge_expired(PDO $pdo) {
    hg_ensure_destroy_col($pdo);
    try {
        $s = $pdo->prepare('SELECT id FROM hg_messages WHERE destroy_at IS NOT NULL AND destroy_at < ? LIMIT 200');
        $s->execute([time() * 1000]);
        foreach ($s->fetchAll(PDO::FETCH_COLUMN) as $mid) {
            $pdo->prepare('DELETE FROM hg_messages WHERE id = ?')->execute([$mid]);
            hg_log($pdo, 'hg_messages', (string)$mid);
        }
    } catch (Throwable $e) {}
}

function hg_sanitize_user_for_peer(array $u, string $viewerId): array {
    unset($u['passHash'], $u['salt'], $u['password'], $u['fcmTokens'], $u['fcmToken'], $u['turnCred'], $u['turnUser']);
    if (($u['id'] ?? '') !== $viewerId) {
        unset($u['email'], $u['hgSettings'], $u['hiddenChats']);
        // приватность Premium: невидимка и «скрыть время посещения» скрываются на сервере
        if (hg_is_premium($u)) {
            if (($u['status'] ?? '') === 'invisible') {
                $u['isOnline'] = false; unset($u['lastSeenAt']); $u['lastSeenHidden'] = true;
            } elseif (!empty($u['privacy']['hideLastSeen'])) {
                unset($u['lastSeenAt']); $u['lastSeenHidden'] = true;
            }
        }
        unset($u['privacy']);
    }
    return $u;
}

// =====================================================================
//  ВХОД НА КОМПЬЮТЕРЕ ПО QR-КОДУ (desktop <- android)
// =====================================================================
function hg_qr_out($arr) {
    echo json_encode($arr, JSON_UNESCAPED_UNICODE);
    exit;
}
function hg_qr_err($msg) {
    hg_qr_out(['ok' => false, 'error' => $msg]);
}
function hg_qr_clean_id($v) {
    $id = strtoupper(preg_replace('/[^A-Za-z0-9]/', '', (string) $v));
    return strlen($id) === 10 ? $id : '';
}
function hg_qr_new_id() {
    $alpha = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    $s = '';
    for ($i = 0; $i < 10; $i++) {
        $s .= $alpha[random_int(0, 31)];
    }
    return $s;
}
function hg_qr_row($pdo, $id) {
    $st = $pdo->prepare('SELECT * FROM hg_qr_sessions WHERE id = ?');
    $st->execute([$id]);
    return $st->fetch(PDO::FETCH_ASSOC);
}
function hg_qr_check_open($row, $now) {
    if (!$row) hg_qr_err('QR-код не найден или устарел. Обновите его на компьютере.');
    if (in_array($row['status'], ['approved', 'used'], true)) hg_qr_err('Этот QR-код уже использован.');
    if ($row['status'] === 'rejected') hg_qr_err('Вход по этому QR-коду был отклонён.');
    if ((int) $row['expires_at'] < $now) hg_qr_err('QR-код устарел. Обновите его на компьютере.');
}

if (strpos((string) $action, 'qr_') === 0) {
    $now = time();
    try {
        if ($action === 'qr_create') {
            $pdo->exec("CREATE TABLE IF NOT EXISTS hg_qr_sessions (
                id VARCHAR(16) NOT NULL PRIMARY KEY,
                secret_hash CHAR(64) NOT NULL,
                status VARCHAR(12) NOT NULL DEFAULT 'pending',
                device VARCHAR(80) NOT NULL DEFAULT '',
                ip VARCHAR(45) NOT NULL DEFAULT '',
                user_id VARCHAR(100) NOT NULL DEFAULT '',
                created_at BIGINT NOT NULL,
                expires_at BIGINT NOT NULL,
                approved_at BIGINT NOT NULL DEFAULT 0,
                KEY idx_created (created_at),
                KEY idx_ip_created (ip, created_at)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");

            $device = trim((string) ($body['device'] ?? ''));
            $device = preg_replace('/[\x00-\x1F\x7F<>]/u', '', $device);
            $device = function_exists('mb_substr') ? mb_substr($device, 0, 60) : substr($device, 0, 60);
            if ($device === '') $device = 'Компьютер';
            $ip = substr((string) ($_SERVER['REMOTE_ADDR'] ?? ''), 0, 45);

            $pdo->prepare('DELETE FROM hg_qr_sessions WHERE created_at < ?')->execute([$now - 3600]);
            $cnt = $pdo->prepare('SELECT COUNT(*) FROM hg_qr_sessions WHERE ip = ? AND created_at > ?');
            $cnt->execute([$ip, $now - 300]);
            if ((int) $cnt->fetchColumn() >= 40) {
                hg_qr_err('Слишком много запросов QR-кода. Подождите пару минут.');
            }

            $secret = bin2hex(random_bytes(16));
            $ttl = 120;
            for ($i = 0; $i < 6; $i++) {
                $id = hg_qr_new_id();
                try {
                    $ins = $pdo->prepare("INSERT INTO hg_qr_sessions
                        (id, secret_hash, status, device, ip, user_id, created_at, expires_at, approved_at)
                        VALUES (?, ?, 'pending', ?, ?, '', ?, ?, 0)");
                    $ins->execute([$id, hash('sha256', $secret), $device, $ip, $now, $now + $ttl]);
                    hg_qr_out(['ok' => true, 'id' => $id, 'secret' => $secret, 'ttl' => $ttl]);
                } catch (PDOException $e) {
                    if ($i === 5) throw $e;
                }
            }
        }

        if ($action === 'qr_peek') {
            $id = hg_qr_clean_id($body['id'] ?? '');
            if (!$id) hg_qr_err('Это не QR-код входа HYPERMES.');
            $row = hg_qr_row($pdo, $id);
            hg_qr_check_open($row, $now);
            if ($row['status'] === 'pending') {
                $pdo->prepare("UPDATE hg_qr_sessions SET status = 'scanned' WHERE id = ? AND status = 'pending'")->execute([$id]);
            }
            hg_qr_out([
                'ok' => true,
                'device' => $row['device'],
                'ageSec' => max(0, $now - (int) $row['created_at']),
                'expiresIn' => max(0, (int) $row['expires_at'] - $now),
            ]);
        }

        if ($action === 'qr_approve') {
            $id = hg_qr_clean_id($body['id'] ?? '');
            if (!$id) hg_qr_err('Это не QR-код входа HYPERMES.');
            $uid = (string)(hg_session($pdo, $reqToken)['user_id'] ?? '');
            if ($uid === '' || strlen($uid) > 100) hg_qr_err('Не указан аккаунт.');
            $row = hg_qr_row($pdo, $id);
            hg_qr_check_open($row, $now);

            $su = $pdo->prepare('SELECT id, data FROM hg_users WHERE id = ?');
            $su->execute([$uid]);
            $u = $su->fetch(PDO::FETCH_ASSOC);
            if (!$u) hg_qr_err('Аккаунт не найден.');
            $ud = json_decode($u['data'], true) ?: [];
            if (!empty($ud['banned'])) hg_qr_err('Аккаунт заблокирован.');

            $up = $pdo->prepare("UPDATE hg_qr_sessions
                SET status = 'approved', user_id = ?, approved_at = ?
                WHERE id = ? AND status IN ('pending', 'scanned') AND expires_at >= ?");
            $up->execute([$u['id'], $now, $id, $now]);
            if ($up->rowCount() !== 1) hg_qr_err('QR-код уже использован или устарел.');
            hg_qr_out(['ok' => true]);
        }

        if ($action === 'qr_reject') {
            // Отклонить вход может только авторизованный пользователь.
            $rejectSession = hg_session($pdo, $reqToken);
            $rejectUid = (string)($rejectSession['user_id'] ?? '');
            $rejectUser = $rejectUid !== '' ? hg_row($pdo, 'hg_users', $rejectUid) : null;
            if (!$rejectUser || !empty($rejectUser['banned'])) {
                http_response_code(401);
                hg_qr_err('Войдите в аккаунт, чтобы отклонить вход.');
            }
            $id = hg_qr_clean_id($body['id'] ?? '');
            if ($id) {
                $pdo->prepare("UPDATE hg_qr_sessions SET status = 'rejected' WHERE id = ? AND status IN ('pending', 'scanned')")->execute([$id]);
            }
            hg_qr_out(['ok' => true]);
        }

        if ($action === 'qr_poll') {
            $id = hg_qr_clean_id($body['id'] ?? '');
            $secret = (string) ($body['secret'] ?? '');
            if (!$id || !preg_match('/^[a-f0-9]{32}$/', $secret)) hg_qr_out(['ok' => true, 'status' => 'expired']);
            $row = hg_qr_row($pdo, $id);
            if (!$row || !hash_equals($row['secret_hash'], hash('sha256', $secret))) {
                hg_qr_out(['ok' => true, 'status' => 'expired']);
            }
            $status = $row['status'];

            if ($status === 'approved') {
                if ((int) $row['approved_at'] < $now - 60) hg_qr_out(['ok' => true, 'status' => 'expired']);
                $up = $pdo->prepare("UPDATE hg_qr_sessions SET status = 'used' WHERE id = ? AND status = 'approved'");
                $up->execute([$id]);
                if ($up->rowCount() === 1) {
                    $approvedUid = (string)$row['user_id'];
                    hg_qr_out([
                        'ok' => true,
                        'status' => 'approved',
                        'userId' => $approvedUid,
                        'token'  => hg_new_session($pdo, $approvedUid)
                    ]);
                }
                hg_qr_out(['ok' => true, 'status' => 'used']);
            }
            if (($status === 'pending' || $status === 'scanned') && (int) $row['expires_at'] < $now) {
                hg_qr_out(['ok' => true, 'status' => 'expired']);
            }
            hg_qr_out(['ok' => true, 'status' => $status, 'expiresIn' => max(0, (int) $row['expires_at'] - $now)]);
        }

        hg_qr_err('Неизвестное QR-действие.');
    } catch (Throwable $e) {
        http_response_code(500);
        echo json_encode(['ok' => false, 'error' => 'QR: ошибка сервера'], JSON_UNESCAPED_UNICODE);
        exit;
    }
}

function hg_out(array $a, int $code = 200) {
    http_response_code($code);
    $a['now'] = (int)(microtime(true) * 1000);
    $json = json_encode($a, JSON_UNESCAPED_UNICODE);
    // сжимаем большие ответы: загрузка в разы быстрее на медленной сети
    if (strlen($json) > 2000 && function_exists('gzencode') && !ini_get('zlib.output_compression') && !headers_sent()
        && stripos($_SERVER['HTTP_ACCEPT_ENCODING'] ?? '', 'gzip') !== false) {
        header('Content-Encoding: gzip'); header('Vary: Accept-Encoding', false);
        $json = gzencode($json, 5);
    }
    echo $json; exit;
}
function hg_deny(string $m = 'Нет доступа', int $code = 403) { global $pdo; if ($pdo->inTransaction()) $pdo->rollBack(); hg_out(['ok' => false, 'error' => $m], $code); }
function hg_row(PDO $pdo, string $col, string $id): ?array {
    $s = $pdo->prepare("SELECT data FROM `$col` WHERE id = ?"); $s->execute([$id]); $r = $s->fetchColumn();
    return $r === false ? null : (hg_open($r) ?: []);
}
function hg_by_email(PDO $pdo, string $email): ?string {
    $best = null; $at = 0;
    foreach ($pdo->query('SELECT id, data FROM hg_users') as $r) {
        $u = json_decode($r['data'], true) ?: [];
        if (mb_strtolower(trim((string)($u['email'] ?? ''))) !== $email) continue;
        if ($best === null || ($u['createdAt'] ?? 0) < $at) { $best = (string)$r['id']; $at = $u['createdAt'] ?? 0; }
    }
    return $best;
}
function hg_member(?array $c, string $me): bool {
    if (!$c || $me === '') return false;
    // общий чат и канал новостей открыты всем (как и в клиентах), даже если у них появился список members
    if (in_array($c['id'] ?? '', ['global_chat', 'news_channel'], true)) return true;
    if (($c['type'] ?? '') === 'dm' || !empty($c['isSavedChat'])) return in_array($me, $c['participants'] ?? [], true);
    if (($c['ownerId'] ?? '') === $me || in_array($me, $c['admins'] ?? [], true)) return true;
    // Private groups fail closed: a missing members list must never make the
    // conversation visible to every signed-in account.
    return isset($c['members']) && is_array($c['members']) && in_array($me, $c['members'], true);
}
function hg_manager(?array $c, string $me): bool { return $c && (($c['ownerId'] ?? '') === $me || in_array($me, $c['admins'] ?? [], true)); }
function hg_visible(?array $c, string $me): bool {
    return hg_member($c, $me) || ($c && ($c['type'] ?? '') !== 'dm' && empty($c['isSavedChat']) && !empty($c['isPublic']));
}

// защита от XSS: чистим всё, что клиенты вставляют в HTML
function hg_clean($v, string $key = '') {
    if (is_array($v)) {
        $out = [];
        foreach ($v as $k => $x) {
            if ($key === 'reactions' && (mb_strlen((string)$k) > 16 || preg_match('/[<>"\'`&\\\\]/', (string)$k))) continue;
            $out[$k] = hg_clean($x, is_int($k) ? $key : (string)$k);
        }
        return $out;
    }
    if (!is_string($v) || $v === '') return $v;
    if (preg_match('/^(id|chatId|senderId|authorId|ownerId|from|to|userId|members|admins|participants|muted|likes|views|pinnedMessageId|replyToId|typingChatId|inviteCode)$/', $key))
        return (string)preg_replace('/[^\p{L}\p{N}_@.:\-]/u', '', $v);
    if (preg_match('/url$/i', $key) && $key !== 'turnUrl')
        return preg_match('~^(https?://[^\s"\'<>`\\\\]+|data:[\w.+/-]+(;[\w-]+=[\w.,-]+)*;base64,[A-Za-z0-9+/=]+)$~', $v) ? $v : '';
    if (preg_match('/(color|style)$/i', $key)) return str_replace(['<', '>', '"', "'", '`', ';', '\\'], '', $v);
    if (preg_match('/^(displayName|title|name|username|handle|description|customStatusText|customTitle|mood|status|bio|question|options|fileName|initials|tz)$/', $key))
        return str_replace(['<', '>', '"', "'", '`', '\\'], ['‹', '›', '”', '’', '’', '/'], $v);
    return $v;
}
// шифрование сообщений в базе
function hg_seal(string $json): string {
    global $APP_SECRET; $iv = random_bytes(12); $tag = '';
    $c = openssl_encrypt($json, 'aes-256-gcm', hash('sha256', 'msg' . $APP_SECRET, true), OPENSSL_RAW_DATA, $iv, $tag);
    if ($c === false) hg_deny('Ошибка шифрования', 500);
    return json_encode(['enc1' => base64_encode($iv . $tag . $c)]);
}
function hg_open(string $raw): ?array {
    global $APP_SECRET; $d = json_decode($raw, true);
    if (!isset($d['enc1'])) return $d;
    $b = base64_decode($d['enc1']);
    $j = openssl_decrypt(substr($b, 28), 'aes-256-gcm', hash('sha256', 'msg' . $APP_SECRET, true), OPENSSL_RAW_DATA, substr($b, 0, 12), substr($b, 12, 16));
    return $j === false ? null : json_decode($j, true);
}
// из присланных реакций, голосов и комментариев берём только действия самого пользователя
function hg_mine(array $old, array $new, string $me): array {
    $old = array_values(array_diff($old, [$me]));
    if (in_array($me, $new, true)) $old[] = $me;
    return $old;
}
function hg_merge(array $cur, array $new, string $me, bool $moderator): array {
    foreach (['likes', 'views'] as $k) if (isset($new[$k])) $new[$k] = hg_mine($cur[$k] ?? [], (array)$new[$k], $me);
    if (isset($new['reactions'])) {
        $a = $cur['reactions'] ?? []; $b = (array)$new['reactions']; $res = [];
        foreach (array_keys($a + $b) as $e) if ($x = hg_mine($a[$e] ?? [], $b[$e] ?? [], $me)) $res[$e] = $x;
        if ($res) $new['reactions'] = $res; else unset($new['reactions']);
    }
    if (isset($cur['poll'], $new['poll'])) {
        $poll = $cur['poll'];
        if (isset($new['poll']['votes'][$me])) $poll['votes'][$me] = $new['poll']['votes'][$me]; else unset($poll['votes'][$me]);
        if (empty($poll['votes'])) unset($poll['votes']);
        $new['poll'] = $poll;
    }
    if (isset($new['comments'])) {
        // Keep comments from other authors immutable, but merge the current
        // user's like/unlike action into each existing comment. Previously
        // likes on another user's comment were silently discarded here.
        $sent = array_column((array)$new['comments'], null, 'id'); $res = [];
        foreach ($cur['comments'] ?? [] as $c) {
            $id = $c['id'] ?? '';
            if (isset($sent[$id])) {
                $incoming = (array)$sent[$id];
                if (($c['authorId'] ?? '') === $me || $moderator) {
                    $merged = array_merge($c, $incoming);
                } else {
                    $merged = $c;
                }
                $merged['likes'] = hg_mine((array)($c['likes'] ?? []), (array)($incoming['likes'] ?? ($c['likes'] ?? [])), $me);
                $res[] = $merged;
                unset($sent[$id]);
            } elseif (($c['authorId'] ?? '') !== $me && !$moderator) {
                $res[] = $c;
            }
        }
        foreach ($sent as $c) if (($c['authorId'] ?? '') === $me) $res[] = $c;
        $new['comments'] = $res;
    }
    return $new;
}

// журнал изменений для обновлений в реальном времени
$pdo->exec("CREATE TABLE IF NOT EXISTS hg_events (seq BIGINT AUTO_INCREMENT PRIMARY KEY, col VARCHAR(20) NOT NULL, doc_id VARCHAR(120) NOT NULL)");
function hg_log(PDO $pdo, string $col, string $id) {
    $pdo->prepare('INSERT INTO hg_events (col, doc_id) VALUES (?, ?)')->execute([$col, $id]);
    $seq = (int)$pdo->lastInsertId();
    if ($seq % 500 === 0) $pdo->exec('DELETE FROM hg_events WHERE seq < ' . ($seq - 5000));
}
function hg_seq(PDO $pdo): int { return (int)$pdo->query('SELECT COALESCE(MAX(seq), 0) FROM hg_events')->fetchColumn(); }

// большие файлы не гоняем в каждой синхронизации: вместо них подписанная ссылка
function hg_file_sig(string $id): string { $c = require dirname(__DIR__) . '/hg_config.php'; return hash_hmac('sha256', 'file:' . $id, $c['app_secret']); }
function hg_slim(array $rows): array {
    foreach ($rows as $id => &$m) {
        if (strlen((string)($m['fileAttachment']['url'] ?? '')) > 1000000)
            $m['fileAttachment']['url'] = 'https://' . $_SERVER['HTTP_HOST'] . $_SERVER['SCRIPT_NAME'] . '?action=file&id=' . rawurlencode((string)$id) . '&sig=' . hg_file_sig((string)$id);
    }
    return $rows;
}
if ($action === 'file') {
    $id = (string)($_GET['id'] ?? '');
    if (!hash_equals(hg_file_sig($id), (string)($_GET['sig'] ?? ''))) hg_deny('Нет доступа', 403);
    $m = hg_row($pdo, 'hg_messages', $id);
    if (!$m || !preg_match('/^data:[^,]*;base64,/', (string)($m['fileAttachment']['url'] ?? ''), $p)) hg_deny('Файл не найден', 404);
    header('Content-Type: application/octet-stream');
    header("Content-Disposition: attachment; filename*=UTF-8''" . rawurlencode((string)($m['fileAttachment']['name'] ?? 'file')));
    echo base64_decode(substr($m['fileAttachment']['url'], strlen($p[0])));
    exit;
}
// приложение свернули или закрыли: сразу «не в сети» (сессия остаётся)
if ($action === 'offline') {
    $u = (string)(hg_session($pdo, $reqToken)['user_id'] ?? '');
    if ($u !== '' && ($d = hg_row($pdo, 'hg_users', $u))) {
        $d['isOnline'] = false; $d['lastSeenAt'] = time() * 1000;
        $pdo->prepare('UPDATE hg_users SET data = ? WHERE id = ?')->execute([json_encode($d, JSON_UNESCAPED_UNICODE), $u]);
        hg_log($pdo, 'hg_users', $u);
    }
    hg_out(['ok' => true]);
}

if ($action === 'logout') {
    $u = (string)(hg_session($pdo, $reqToken)['user_id'] ?? '');
    if ($u !== '' && ($d = hg_row($pdo, 'hg_users', $u))) {
        $d['isOnline'] = false; $d['lastSeenAt'] = time() * 1000;
        $pdo->prepare('UPDATE hg_users SET data = ? WHERE id = ?')->execute([json_encode($d, JSON_UNESCAPED_UNICODE), $u]);
        hg_log($pdo, 'hg_users', $u);
    }
    $pdo->prepare('DELETE FROM hg_sessions WHERE token_hash = ?')->execute([hash('sha256', $reqToken)]);
    hg_out(['ok' => true]);
}

// красивое письмо с кодом входа в стиле мессенджера (тёмная тема, сиреневый акцент)
function hg_mail_html(string $code): string {
    $cells = '';
    foreach (str_split($code) as $i => $d) {
        $d = htmlspecialchars($d, ENT_QUOTES, 'UTF-8');
        $cells .= '<td width="44" height="56" align="center" style="background:#1d1b20;border:1px solid #36323e;border-radius:12px;'
            . 'font-family:\'SF Mono\',Consolas,Menlo,monospace;font-size:28px;font-weight:700;color:#eaddff;">' . $d . '</td>';
        if ($i < strlen($code) - 1) $cells .= '<td width="8" style="font-size:0;line-height:0;">&nbsp;</td>';
    }
    return <<<HTML
<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="dark">
<meta name="supported-color-schemes" content="dark">
<title>Код входа HYPERMES</title>
</head>
<body style="margin:0;padding:0;background:#0b0a0f;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:#0b0a0f;">Ваш код входа: {$code}. Действует 10 минут.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0b0a0f;">
<tr><td align="center" style="padding:32px 16px;">
  <table role="presentation" width="480" cellpadding="0" cellspacing="0" style="width:100%;max-width:480px;background:#141218;border:1px solid #2b2831;border-radius:24px;">
    <tr><td style="padding:36px 32px 8px 32px;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
      <div style="font-size:32px;line-height:1;font-weight:800;letter-spacing:-0.03em;color:#e6e0e9;">hypermes<span style="color:#d0bcff;">.</span></div>
      <div style="margin-top:10px;font-size:11px;font-weight:600;letter-spacing:0.14em;text-transform:uppercase;color:#938f99;">Подтверждение входа</div>
    </td></tr>
    <tr><td style="padding:24px 32px 0 32px;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
      <div style="font-size:16px;line-height:1.5;color:#cac4d0;">Введите этот код в приложении HYPERMES, чтобы войти в аккаунт:</div>
    </td></tr>
    <tr><td align="center" style="padding:24px 32px 8px 32px;">
      <table role="presentation" cellpadding="0" cellspacing="0"><tr>{$cells}</tr></table>
    </td></tr>
    <tr><td align="center" style="padding:16px 32px 0 32px;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
      <span style="display:inline-block;padding:6px 14px;border-radius:999px;background:#2b2538;font-size:13px;color:#d0bcff;">Действует 10 минут</span>
    </td></tr>
    <tr><td style="padding:28px 32px 0 32px;"><div style="height:1px;background:#2b2831;line-height:1px;font-size:1px;">&nbsp;</div></td></tr>
    <tr><td style="padding:20px 32px 32px 32px;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
      <div style="font-size:13px;line-height:1.6;color:#938f99;">Никому не сообщайте этот код, даже если просят от имени HYPERMES. Если вы не запрашивали вход, просто проигнорируйте это письмо: без кода никто не сможет войти в ваш аккаунт.</div>
    </td></tr>
  </table>
  <div style="padding:20px 0 0 0;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:12px;color:#625d6b;">HYPERMES &middot; hypermes.space</div>
</td></tr>
</table>
</body>
</html>
HTML;
}

// отправка письма через Resend: короткие таймауты, один повтор, понятная причина ошибки
function hg_send_code_mail(array $CFG, string $email, string $code): array {
    $key = trim((string)($CFG['resend_key'] ?? ''));
    if ($key === '') return [false, 'в hg_config.php нет resend_key'];
    if (!function_exists('curl_init')) return [false, 'на хостинге выключен модуль curl'];
    $from = (string)($CFG['mail_from'] ?? 'HYPERMES <onboarding@hypermes.space>');
    $payload = json_encode(['from' => $from, 'to' => [$email],
        'subject' => "Код HYPERMES: $code", 'html' => hg_mail_html($code),
        'text' => "Код входа HYPERMES: $code\nДействует 10 минут. Никому не сообщайте этот код. Если вы не запрашивали вход, проигнорируйте письмо."]);
    $why = 'неизвестная ошибка';
    for ($try = 0; $try < 2; $try++) {
        $ch = curl_init('https://api.resend.com/emails');
        curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_POST => true,
            CURLOPT_CONNECTTIMEOUT => 5, CURLOPT_TIMEOUT => 10, CURLOPT_POSTFIELDS => $payload,
            CURLOPT_HTTPHEADER => ['Authorization: Bearer ' . $key, 'Content-Type: application/json',
                'Idempotency-Key: hg-otp-' . substr(hash('sha256', $email . '|' . $code), 0, 40)]]);
        $res = curl_exec($ch); $st = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE); $err = curl_error($ch); curl_close($ch);
        if ($res !== false && $st >= 200 && $st < 300) return [true, ''];
        if ($res === false) { $why = 'нет связи с Resend (' . $err . ')'; }
        else {
            $j = json_decode((string)$res, true);
            $why = 'Resend ' . $st . ': ' . ($j['message'] ?? mb_substr((string)$res, 0, 160));
            if ($st < 500 && $st !== 429) break;   // ошибка в настройках — повтор не поможет
        }
        if ($try === 0) usleep(400000);
    }
    return [false, $why];
}

if ($action === 'auth_request_code') {
    $email = mb_strtolower(trim((string)($body['email'] ?? '')));
    if (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($email) > 120) hg_deny('Некорректный email', 400);
    $h = hash('sha256', $email); $ip = (string)($_SERVER['REMOTE_ADDR'] ?? ''); $t = time();
    $s = $pdo->prepare('SELECT sent_at, code_hash FROM hg_otp WHERE email_hash = ?'); $s->execute([$h]);
    $prev = $s->fetch(PDO::FETCH_ASSOC) ?: ['sent_at' => 0, 'code_hash' => ''];
    $ago = $t - (int)$prev['sent_at'];
    if ($ago < 25) {
        // код только что отправлен: повторный запрос (двойной тап, повтор после таймаута) не шлёт второе письмо
        if ($prev['code_hash'] !== '') hg_out(['ok' => true, 'already' => true, 'wait' => 25 - $ago]);
        hg_deny('Подождите ' . (25 - $ago) . ' сек и запросите код ещё раз', 429);
    }
    $s = $pdo->prepare('SELECT COUNT(*) FROM hg_otp WHERE ip = ? AND sent_at > ?'); $s->execute([$ip, $t - 600]);
    if ((int)$s->fetchColumn() >= 15) hg_deny('Слишком много запросов. Подождите несколько минут', 429);
    $code = (string)random_int(100000, 999999);
    $codeHash = hash_hmac('sha256', $code, $APP_SECRET);
    $pdo->prepare('REPLACE INTO hg_otp (email_hash, code_hash, attempts, sent_at, ip) VALUES (?, ?, 0, ?, ?)')
        ->execute([$h, $codeHash, $t, $ip]);
    [$sent, $why] = hg_send_code_mail($CFG, $email, $code);
    if (!$sent) {
        // письмо не ушло: убираем запись, чтобы можно было сразу повторить, а не ждать паузу
        $pdo->prepare('DELETE FROM hg_otp WHERE email_hash = ? AND code_hash = ?')->execute([$h, $codeHash]);
        error_log('HYPERMES mail: ' . $why);
        hg_out(['ok' => false, 'error' => 'Не удалось отправить письмо. Попробуйте ещё раз через несколько секунд', 'detail' => $why], 502);
    }
    hg_out(['ok' => true]);
}
if ($action === 'auth_verify') {
    $email = mb_strtolower(trim((string)($body['email'] ?? '')));
    if (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($email) > 120) hg_deny('Некорректный email', 400);
    $h = hash('sha256', $email);
    // Блокируем строку OTP на время проверки: один код может создать только одну сессию.
    // Неверные попытки фиксируются и сохраняются даже при отказе.
    $pdo->beginTransaction();
    $s = $pdo->prepare('SELECT code_hash, attempts, sent_at FROM hg_otp WHERE email_hash = ? FOR UPDATE');
    $s->execute([$h]);
    $otp = $s->fetch(PDO::FETCH_ASSOC);
    if (!$otp || (int)$otp['sent_at'] <= time() - 600 || (int)$otp['attempts'] >= 5 || (string)$otp['code_hash'] === '') {
        $pdo->rollBack();
        hg_deny('Код истёк. Запросите новый', 400);
    }
    $pdo->prepare('UPDATE hg_otp SET attempts = attempts + 1 WHERE email_hash = ?')->execute([$h]);
    $expected = hash_hmac('sha256', trim((string)($body['code'] ?? '')), $APP_SECRET);
    if (!hash_equals((string)$otp['code_hash'], $expected)) {
        $pdo->commit();
        hg_deny('Неверный код', 400);
    }
    // Одноразово потребляем код внутри той же транзакции, что и создание сессии.
    $consume = $pdo->prepare("UPDATE hg_otp SET code_hash = '' WHERE email_hash = ? AND code_hash = ?");
    $consume->execute([$h, $otp['code_hash']]);
    if ($consume->rowCount() !== 1) {
        $pdo->rollBack();
        hg_deny('Код уже использован. Запросите новый', 409);
    }
    $uid = hg_by_email($pdo, $email);
    $token = hg_new_session($pdo, $uid ?? '', $uid === null ? $email : '');
    $pdo->commit();
    hg_out(['ok' => true, 'userId' => $uid, 'token' => $token]);
}

$sess = hg_session($pdo, $reqToken);
$me = (string)($sess['user_id'] ?? '');
$meUser = $me !== '' ? hg_row($pdo, 'hg_users', $me) : null;
if (!$meUser || !empty($meUser['banned'])) $me = '';
$isAdmin = $me !== '' && (($meUser['role'] ?? '') === 'admin' || in_array($me, $ADMIN_IDS, true));

// регистрация ещё не закончена — это не «умершая» сессия
$hgPending = $me === '' && $sess && $sess['reg_email'] !== '';
if ($action === 'whoami') {
    if ($hgPending) hg_deny('Завершите регистрацию', 403);
    if ($me === '') hg_deny('Войдите в аккаунт заново', 401);
    hg_out(['ok' => true, 'me' => $me]);
}
// мёртвый токен: раньше отдавали пустые данные с ok:true, и клиент зависал на загрузке
if ($action === 'sync' && $me === '' && $reqToken !== '' && !$hgPending) hg_deny('Войдите в аккаунт заново', 401);

// один раз заставляем все устройства заново скачать чаты (у них в кэше копия без общего чата)
if ($action === 'sync' && $me !== '') {
    $pdo->exec("CREATE TABLE IF NOT EXISTS hg_kv (kk VARCHAR(60) NOT NULL PRIMARY KEY, vv MEDIUMTEXT NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    if (!hg_kv_get($pdo, 'fix_system_chats', 0)) { hg_log($pdo, 'hg_chats', 'global_chat'); hg_kv_set($pdo, 'fix_system_chats', 1); }
}

if ($action === 'sync') {
    if ($me !== '') hg_purge_expired($pdo);
    $since = (int)($body['since'] ?? 0); $wait = min(15, max(0, (int)($body['wait'] ?? 0)));
    $seq = hg_seq($pdo);
    if ($seq === 0) { hg_log($pdo, 'init', ''); $seq = hg_seq($pdo); }
    // long polling: держим запрос, пока не появится изменение
    // long polling занимает PHP-процесс на всё время ожидания: ограничиваем число таких запросов,
    // чтобы вход, отправка и обычные запросы не стояли в очереди за ожидающими (из-за этого «зависало»)
    $hgBusy = false;
    if ($me !== '' && $since > 0 && $seq <= $since && $wait > 0) {
        $hgSlot = null; $hgCan = false; $hgMax = max(1, (int)($CFG['poll_slots'] ?? 6));
        for ($i = 0; $i < $hgMax; $i++) {
            $fp = @fopen(sys_get_temp_dir() . '/hg_poll_' . $i . '.lock', 'c');
            if (!$fp) continue;
            $hgCan = true;
            if (@flock($fp, LOCK_EX | LOCK_NB)) { $hgSlot = $fp; break; }
            fclose($fp);
        }
        if ($hgCan && $hgSlot === null) { $wait = 0; $hgBusy = true; }   // все места заняты: отвечаем сразу, клиент спросит позже
    }
    while ($me !== '' && $since > 0 && $seq <= $since && $wait-- > 0) {
        $pdo = null; // пока ждём — не занимаем соединение с БД (на хостинге их лимит)
        sleep(1);
        try {
            $pdo = new PDO("mysql:host=$DB_HOST;dbname=$DB_NAME;charset=utf8mb4", $DB_USER, $DB_PASS, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_TIMEOUT => 5]);
        } catch (Throwable $e) {
            http_response_code(503); header('Retry-After: 2');
            echo json_encode(['ok' => false, 'error' => 'Сервер перегружен, повторите через пару секунд']);
            exit;
        }
        $seq = hg_seq($pdo);
    }
    $min = (int)$pdo->query('SELECT COALESCE(MIN(seq), 0) FROM hg_events')->fetchColumn();
    if ($me !== '' && $since > 0 && $since <= $seq && $since + 1 >= $min) {
        $s = $pdo->prepare('SELECT DISTINCT col, doc_id FROM hg_events WHERE seq > ? AND seq <= ?'); $s->execute([$since, $seq]);
        $ev = $s->fetchAll(PDO::FETCH_ASSOC);
        // изменились чаты (мог поменяться доступ): отдаём всё заново
        if (!in_array('hg_chats', array_column($ev, 'col'), true)) {
            $data = []; $deleted = [];
            foreach ($ev as $e) {
                $t = $e['col']; $id = $e['doc_id'];
                if (!in_array($t, $ALLOWED, true)) continue;
                $d = hg_row($pdo, $t, $id);
                if ($d === null) { $deleted[] = [$t, $id]; continue; }
                if ($t === 'hg_messages') {
                    $cid = (string)($d['chatId'] ?? '');
                    if ($cid !== 'saved_only_' . $me && !hg_visible(hg_row($pdo, 'hg_chats', $cid), $me)) continue;
                }
                if ($t === 'hg_users') $d = hg_sanitize_user_for_peer($d, $me);
                $data[$t][$id] = hg_clean($d);
            }
            if (isset($data['hg_messages'])) $data['hg_messages'] = hg_slim($data['hg_messages']);
            hg_out(['ok' => true, 'busy' => $hgBusy, 'full' => false, 'seq' => $seq, 'data' => $data, 'deleted' => $deleted]);
        }
    }
    $res = array_fill_keys($ALLOWED, []);
    if ($me !== '') {
        // своё «Избранное» доступно всегда, даже без записи в hg_chats
        $chats = ['saved_only_' . $me => true]; $per = [];
        foreach ($ALLOWED as $t) {
            $order = ($t === 'hg_messages' || $t === 'hg_posts') ? 'ORDER BY ts DESC' : '';
            $n = 0;
            foreach ($pdo->query("SELECT id, data FROM `$t` $order") as $r) {
                $d = hg_open($r['data']); if ($d === null) continue;
                $d = hg_clean($d);
                if ($t === 'hg_users') $d = hg_sanitize_user_for_peer($d, $me);
                if ($t === 'hg_chats') {
                    if (!hg_visible($d, $me)) continue;
                    $chats[$r['id']] = true;
                    if (!hg_member($d, $me)) unset($d['inviteCode']);
                }
                if ($t === 'hg_messages' && !isset($chats[$d['chatId'] ?? ''])) continue;
                        $res[$t][$r['id']] = $d;
                if ($t === 'hg_posts' && ++$n >= 300) break;
            }
        }
    }
    if (isset($res['hg_messages'])) $res['hg_messages'] = hg_slim($res['hg_messages']);
    hg_out(['ok' => true, 'busy' => $hgBusy, 'full' => true, 'seq' => $seq, 'data' => $res]);
}

// регистрация: только с подтверждённой почтой
if ($me === '' && $sess && $sess['reg_email'] !== '' && $action === 'set' && ($body['collection'] ?? '') === 'hg_users') {
    $id = (string)($body['id'] ?? ''); $d = $body['data'] ?? null;
    if (!is_array($d) || !preg_match('/^[a-z0-9_]{2,40}$/i', $id) || in_array(strtolower($id), $ADMIN_IDS, true) || hg_row($pdo, 'hg_users', $id) !== null) hg_deny('Юзернейм занят или недопустим');
    unset($d['customTitle'], $d['passHash'], $d['salt'], $d['password']);
    $d = array_merge($d, ['id' => $id, 'email' => $sess['reg_email'], 'role' => 'user', 'banned' => false,
        'badges' => ['verified' => false, 'premium' => false, 'staff' => false, 'scam' => false]]);
    $d = hg_clean($d);
    $pdo->prepare('INSERT INTO hg_users (id, data, updated_at) VALUES (?, ?, ?)')->execute([$id, json_encode($d, JSON_UNESCAPED_UNICODE), time() * 1000]);
    hg_log($pdo, 'hg_users', $id);
    $pdo->prepare("UPDATE hg_sessions SET user_id = ?, reg_email = '' WHERE token_hash = ?")->execute([$id, hash('sha256', $reqToken)]);
    hg_out(['ok' => true]);
}
if ($hgPending) hg_deny('Завершите регистрацию', 403);
if ($me === '') hg_deny('Войдите в аккаунт заново', 401);

// =====================================================================
//  PREMIUM: заявки на оплату и ручное подтверждение админом
// =====================================================================
$pdo->exec("CREATE TABLE IF NOT EXISTS hg_kv (kk VARCHAR(60) NOT NULL PRIMARY KEY, vv MEDIUMTEXT NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
$pdo->exec("CREATE TABLE IF NOT EXISTS hg_premium_requests (id VARCHAR(40) NOT NULL PRIMARY KEY, user_id VARCHAR(100) NOT NULL, plan VARCHAR(20) NOT NULL, days INT NOT NULL, note VARCHAR(400) NOT NULL, status VARCHAR(12) NOT NULL, reason VARCHAR(200) NOT NULL DEFAULT '', created_at BIGINT NOT NULL, decided_at BIGINT NOT NULL DEFAULT 0, decided_by VARCHAR(100) NOT NULL DEFAULT '', KEY idx_user (user_id), KEY idx_status (status)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
// ---- жалобы на посты, людей, каналы и группы ----
if (in_array($action, ['report_submit', 'reports_list', 'report_resolve'], true)) {
    if ($me === '') hg_deny('Войдите в аккаунт', 401);
    $pdo->exec("CREATE TABLE IF NOT EXISTS hg_reports (id VARCHAR(40) NOT NULL PRIMARY KEY, reporter VARCHAR(120) NOT NULL, kind VARCHAR(10) NOT NULL, target VARCHAR(120) NOT NULL, post_id VARCHAR(120) NOT NULL DEFAULT '', reason VARCHAR(20) NOT NULL, note VARCHAR(600) NOT NULL DEFAULT '', status VARCHAR(12) NOT NULL DEFAULT 'new', created_at BIGINT NOT NULL, decided_by VARCHAR(120) NOT NULL DEFAULT '', KEY k_status (status, created_at), KEY k_dup (reporter, target, post_id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    if ($action === 'report_submit') {
        $kind = (string)($body['kind'] ?? ''); $target = trim((string)($body['target'] ?? '')); $postId = trim((string)($body['postId'] ?? ''));
        $reason = (string)($body['reason'] ?? 'other');
        if (!in_array($kind, ['post', 'user', 'channel', 'group'], true) || $target === '' || strlen($target) > 120 || strlen($postId) > 120) hg_deny('Некорректная жалоба', 400);
        if (!in_array($reason, ['spam', 'abuse', 'violence', 'adult', 'scam', 'illegal', 'other'], true)) $reason = 'other';
        $note = trim(mb_substr((string)($body['note'] ?? ''), 0, 400));
        $col = $kind === 'post' ? 'hg_posts' : ($kind === 'user' ? 'hg_users' : 'hg_chats');
        $row = hg_row($pdo, $col, $target);
        if ($row === null) hg_deny('Объект жалобы не найден', 404);
        if ($target === $me || ($kind === 'post' && ($row['authorId'] ?? '') === $me)) hg_deny('Нельзя пожаловаться на себя', 400);
        $s = $pdo->prepare('SELECT COUNT(*) FROM hg_reports WHERE reporter = ? AND target = ? AND post_id = ? AND created_at > ?');
        $s->execute([$me, $target, $postId, (time() - 86400) * 1000]);
        if ((int)$s->fetchColumn() > 0) hg_deny('Вы уже отправили жалобу на это', 429);
        $s = $pdo->prepare('SELECT COUNT(*) FROM hg_reports WHERE reporter = ? AND created_at > ?'); $s->execute([$me, (time() - 86400) * 1000]);
        if ((int)$s->fetchColumn() >= 30) hg_deny('Слишком много жалоб за сутки', 429);
        $rid = 'rp_' . bin2hex(random_bytes(8));
        $pdo->prepare('INSERT INTO hg_reports (id, reporter, kind, target, post_id, reason, note, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
            ->execute([$rid, $me, $kind, $target, $postId, $reason, $note, 'new', time() * 1000]);
        hg_out(['ok' => true, 'id' => $rid]);
    }
    if (!$isAdmin) hg_deny();
    if ($action === 'reports_list') {
        $rows = $pdo->query("SELECT * FROM hg_reports WHERE status = 'new' ORDER BY created_at DESC LIMIT 200")->fetchAll(PDO::FETCH_ASSOC);
        hg_out(['ok' => true, 'reports' => $rows]);
    }
    if ($action === 'report_resolve') {
        $st = (string)($body['status'] ?? 'done');
        if (!in_array($st, ['done', 'dismissed'], true)) hg_deny('Некорректный статус', 400);
        $pdo->prepare('UPDATE hg_reports SET status = ?, decided_by = ? WHERE id = ?')->execute([$st, $me, (string)($body['id'] ?? '')]);
        hg_out(['ok' => true]);
    }
}

if (in_array($action, ['premium_info', 'premium_request', 'premium_queue', 'premium_decide', 'premium_config', 'premium_cancel'], true)) {
    if ($me === '') hg_deny('Войдите в аккаунт', 401);
    $pcfg = hg_premium_cfg($pdo);
    if ($action === 'premium_info') {
        $s = $pdo->prepare('SELECT id, plan, days, status, reason, created_at FROM hg_premium_requests WHERE user_id = ? ORDER BY created_at DESC LIMIT 5');
        $s->execute([$me]);
        hg_out(['ok' => true, 'plans' => $pcfg['plans'], 'payText' => (string)($pcfg['payText'] ?? ''), 'mine' => $s->fetchAll(PDO::FETCH_ASSOC),
            'free' => HG_FREE, 'prem' => HG_PREM, 'premium' => hg_is_premium($meUser)]);
    }
    if ($action === 'premium_cancel') {
        $pdo->prepare("DELETE FROM hg_premium_requests WHERE user_id = ? AND status = 'pending'")->execute([$me]);
        hg_out(['ok' => true]);
    }
    if ($action === 'premium_request') {
        $found = null;
        foreach ($pcfg['plans'] as $p) if (($p['key'] ?? '') === (string)($body['plan'] ?? '')) $found = $p;
        if (!$found) hg_deny('Неизвестный тариф', 400);
        $note = trim(mb_substr((string)($body['note'] ?? ''), 0, 400));
        if (mb_strlen($note) < 3) hg_deny('Опишите оплату: имя отправителя, последние цифры карты или номер перевода', 400);
        $s = $pdo->prepare("SELECT COUNT(*) FROM hg_premium_requests WHERE user_id = ? AND status = 'pending'"); $s->execute([$me]);
        if ((int)$s->fetchColumn() > 0) hg_deny('У вас уже есть заявка на рассмотрении', 429);
        $s = $pdo->prepare('SELECT COUNT(*) FROM hg_premium_requests WHERE user_id = ? AND created_at > ?'); $s->execute([$me, (time() - 86400) * 1000]);
        if ((int)$s->fetchColumn() >= 5) hg_deny('Слишком много заявок за сутки', 429);
        $rid = 'pr_' . bin2hex(random_bytes(6));
        $pdo->prepare('INSERT INTO hg_premium_requests (id, user_id, plan, days, note, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
            ->execute([$rid, $me, (string)$found['key'], (int)$found['days'], $note, 'pending', time() * 1000]);
        hg_out(['ok' => true, 'id' => $rid]);
    }
    if (!$isAdmin) hg_deny();
    if ($action === 'premium_queue') {
        $pend = $pdo->query("SELECT * FROM hg_premium_requests WHERE status = 'pending' ORDER BY created_at ASC LIMIT 100")->fetchAll(PDO::FETCH_ASSOC);
        $done = $pdo->query("SELECT * FROM hg_premium_requests WHERE status <> 'pending' ORDER BY decided_at DESC LIMIT 30")->fetchAll(PDO::FETCH_ASSOC);
        hg_out(['ok' => true, 'pending' => $pend, 'done' => $done, 'plans' => $pcfg['plans'], 'payText' => (string)($pcfg['payText'] ?? '')]);
    }
    if ($action === 'premium_config') {
        $plans = [];
        foreach ((array)($body['plans'] ?? []) as $p) {
            $key = preg_replace('/[^a-z0-9_]/i', '', (string)($p['key'] ?? ''));
            $days = (int)($p['days'] ?? 0);
            if ($key === '' || $days < 1 || $days > 3650 || count($plans) >= 8) continue;
            $plans[] = ['key' => substr($key, 0, 20), 'title' => mb_substr(trim((string)($p['title'] ?? '')), 0, 40), 'days' => $days, 'price' => mb_substr(trim((string)($p['price'] ?? '')), 0, 40)];
        }
        if (!$plans) hg_deny('Нужен хотя бы один тариф', 400);
        hg_kv_set($pdo, 'premium_cfg', ['plans' => $plans, 'payText' => mb_substr((string)($body['payText'] ?? ''), 0, 1500)]);
        hg_out(['ok' => true]);
    }
    if ($action === 'premium_decide') {
        $rid = (string)($body['id'] ?? ''); $approve = ($body['decision'] ?? '') === 'approve';
        $pdo->beginTransaction();
        $s = $pdo->prepare('SELECT * FROM hg_premium_requests WHERE id = ? FOR UPDATE'); $s->execute([$rid]);
        $r = $s->fetch(PDO::FETCH_ASSOC);
        if (!$r) hg_deny('Заявка не найдена', 404);
        if ($r['status'] !== 'pending') hg_deny('Заявка уже обработана', 409);
        if ($approve) {
            $s = $pdo->prepare('SELECT data FROM hg_users WHERE id = ? FOR UPDATE'); $s->execute([$r['user_id']]);
            $raw = $s->fetchColumn(); $u = $raw === false ? null : json_decode($raw, true);
            if (!is_array($u)) hg_deny('Пользователь не найден', 404);
            $b = $u['badges'] ?? []; $now = time() * 1000;
            if (empty($b['premium']) || !empty($b['premiumUntil'])) {   // «навсегда» не трогаем
                $base = (!empty($b['premiumUntil']) && (int)$b['premiumUntil'] > $now) ? (int)$b['premiumUntil'] : $now;
                $b['premium'] = true; $b['premiumUntil'] = $base + (int)$r['days'] * 86400000;
            }
            $u['badges'] = $b;
            $pdo->prepare('UPDATE hg_users SET data = ?, updated_at = ? WHERE id = ?')->execute([json_encode($u, JSON_UNESCAPED_UNICODE), $now, $r['user_id']]);
            hg_log($pdo, 'hg_users', (string)$r['user_id']);
        }
        $pdo->prepare('UPDATE hg_premium_requests SET status = ?, reason = ?, decided_at = ?, decided_by = ? WHERE id = ?')
            ->execute([$approve ? 'approved' : 'rejected', mb_substr(trim((string)($body['reason'] ?? '')), 0, 200), time() * 1000, $me, $rid]);
        $pdo->commit();
        hg_out(['ok' => true]);
    }
}



// =====================================================================
//  ДРУЗЬЯ: заявки, список, удаление. Приглашать в группы и каналы можно только друзей.
// =====================================================================
$pdo->exec("CREATE TABLE IF NOT EXISTS hg_friends (
    a VARCHAR(100) NOT NULL, b VARCHAR(100) NOT NULL, requester VARCHAR(100) NOT NULL,
    status VARCHAR(10) NOT NULL, created_at BIGINT NOT NULL, PRIMARY KEY (a, b), KEY idx_b (b)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
function hg_pair(string $x, string $y): array { return strcmp($x, $y) <= 0 ? [$x, $y] : [$y, $x]; }
function hg_friend_row(PDO $pdo, string $x, string $y): ?array {
    [$a, $b] = hg_pair($x, $y);
    $s = $pdo->prepare('SELECT * FROM hg_friends WHERE a = ? AND b = ?'); $s->execute([$a, $b]);
    return $s->fetch(PDO::FETCH_ASSOC) ?: null;
}
function hg_are_friends(PDO $pdo, string $x, string $y): bool {
    $r = hg_friend_row($pdo, $x, $y); return $r && $r['status'] === 'accepted';
}
if (strpos((string)$action, 'friend') === 0) {
    if ($me === '') hg_deny('Войдите в аккаунт', 401);
    if ($action === 'friends') {
        $out = ['friends' => [], 'incoming' => [], 'outgoing' => []];
        $s = $pdo->prepare('SELECT * FROM hg_friends WHERE a = ? OR b = ?'); $s->execute([$me, $me]);
        foreach ($s->fetchAll(PDO::FETCH_ASSOC) as $r) {
            $other = $r['a'] === $me ? $r['b'] : $r['a'];
            if ($r['status'] === 'accepted') $out['friends'][] = $other;
            elseif ($r['requester'] === $me) $out['outgoing'][] = $other;
            else $out['incoming'][] = $other;
        }
        hg_out(['ok' => true] + $out);
    }
    $other = (string)preg_replace('/[^\p{L}\p{N}_.\-]/u', '', (string)($body['user'] ?? ''));
    if ($other === '' || $other === $me) hg_deny('Некорректный пользователь', 400);
    $target = hg_row($pdo, 'hg_users', $other);
    if (!$target || !empty($target['banned'])) hg_deny('Пользователь не найден', 404);
    $row = hg_friend_row($pdo, $me, $other);
    [$a, $b] = hg_pair($me, $other);
    if ($action === 'friend_request') {
        if ($row && $row['status'] === 'accepted') hg_out(['ok' => true, 'status' => 'friends']);
        if ($row && $row['requester'] === $other) {            // встречная заявка = дружба
            $pdo->prepare("UPDATE hg_friends SET status = 'accepted' WHERE a = ? AND b = ?")->execute([$a, $b]);
            hg_out(['ok' => true, 'status' => 'friends']);
        }
        if ($row) hg_out(['ok' => true, 'status' => 'pending']);
        $n = $pdo->prepare("SELECT COUNT(*) FROM hg_friends WHERE requester = ? AND status = 'pending'"); $n->execute([$me]);
        if ((int)$n->fetchColumn() >= 50) hg_deny('Слишком много неотвеченных заявок', 429);
        $pdo->prepare("INSERT INTO hg_friends (a, b, requester, status, created_at) VALUES (?, ?, ?, 'pending', ?)")
            ->execute([$a, $b, $me, (int)round(microtime(true) * 1000)]);
        hg_out(['ok' => true, 'status' => 'pending']);
    }
    if ($action === 'friend_accept') {
        if (!$row || $row['status'] !== 'pending' || $row['requester'] !== $other) hg_deny('Заявка не найдена', 404);
        $pdo->prepare("UPDATE hg_friends SET status = 'accepted' WHERE a = ? AND b = ?")->execute([$a, $b]);
        hg_out(['ok' => true]);
    }
    if ($action === 'friend_remove') {   // удалить из друзей, отклонить входящую или отменить исходящую
        $pdo->prepare('DELETE FROM hg_friends WHERE a = ? AND b = ?')->execute([$a, $b]);
        hg_out(['ok' => true]);
    }
    hg_deny('Unknown action', 400);
}
// все, кого приглашают в чат, должны быть друзьями приглашающего (админ сайта — без ограничений)
function hg_check_invitees(PDO $pdo, array $ids, string $me, bool $isAdmin) {
    if ($isAdmin) return;
    foreach (array_unique($ids) as $uid) {
        if ($uid === $me || $uid === '') continue;
        if (!hg_are_friends($pdo, $me, (string)$uid)) hg_deny('Приглашать в группы и каналы можно только друзей', 403);
    }
}

if ($action === 'join_by_code') {
    if ($me === '') hg_deny('Войдите в аккаунт, чтобы вступить в группу', 401);
    // Короткие invite-коды не должны позволять бесконечный перебор.
    $pdo->exec("CREATE TABLE IF NOT EXISTS hg_invite_attempts (
        ip_hash CHAR(64) NOT NULL PRIMARY KEY, window_start BIGINT NOT NULL, attempts INT NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $inviteNow = time();
    $inviteIpHash = hash_hmac('sha256', 'invite:' . (string)($_SERVER['REMOTE_ADDR'] ?? ''), $APP_SECRET);
    $rate = $pdo->prepare("INSERT INTO hg_invite_attempts (ip_hash, window_start, attempts) VALUES (?, ?, 1)
        ON DUPLICATE KEY UPDATE
        attempts = IF(window_start < ?, 1, attempts + 1),
        window_start = IF(window_start < ?, ?, window_start)");
    $rate->execute([$inviteIpHash, $inviteNow, $inviteNow - 600, $inviteNow - 600, $inviteNow]);
    if (($inviteNow % 3600) < 5) {
        $pdo->exec('DELETE FROM hg_invite_attempts WHERE window_start < ' . ($inviteNow - 86400));
    }
    $rate = $pdo->prepare('SELECT attempts FROM hg_invite_attempts WHERE ip_hash = ?');
    $rate->execute([$inviteIpHash]);
    if ((int)$rate->fetchColumn() > 30) hg_deny('Слишком много попыток. Попробуйте позже.', 429);
    $code = strtoupper(trim((string)($body['code'] ?? '')));
    $found = false;
    if ($code !== '') foreach ($pdo->query('SELECT id, data FROM hg_chats') as $r) {
        $c = json_decode($r['data'], true) ?: [];
        if (strtoupper((string)($c['inviteCode'] ?? '')) !== $code || ($c['type'] ?? '') === 'dm') continue;
        $c['members'] = array_values(array_unique(array_merge($c['members'] ?? [], [$me])));
        $pdo->prepare('UPDATE hg_chats SET data = ? WHERE id = ?')->execute([json_encode($c, JSON_UNESCAPED_UNICODE), $r['id']]);
        hg_log($pdo, 'hg_chats', (string)$r['id']);
        $found = true;
    }
    if (!$found) hg_deny('Приглашение не найдено', 404);
    hg_out(['ok' => true]);
}

$pdo->exec("CREATE TABLE IF NOT EXISTS hg_calls (id VARCHAR(100) NOT NULL PRIMARY KEY, data MEDIUMTEXT NOT NULL, updated_at BIGINT NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
// история звонков (hg_calls удаляются после разговора, история остаётся)
$pdo->exec("CREATE TABLE IF NOT EXISTS hg_call_log (
    id VARCHAR(120) NOT NULL PRIMARY KEY, caller VARCHAR(100) NOT NULL, callee VARCHAR(100) NOT NULL,
    video TINYINT NOT NULL DEFAULT 0, result VARCHAR(10) NOT NULL, created_at BIGINT NOT NULL,
    answered_at BIGINT NOT NULL DEFAULT 0, duration INT NOT NULL DEFAULT 0,
    hide_caller TINYINT NOT NULL DEFAULT 0, hide_callee TINYINT NOT NULL DEFAULT 0,
    KEY idx_caller (caller), KEY idx_callee (callee)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
// запись о звонке в личном чате
function hg_call_message(PDO $pdo, string $id) {
    $s = $pdo->prepare('SELECT * FROM hg_call_log WHERE id = ?'); $s->execute([$id]); $c = $s->fetch(PDO::FETCH_ASSOC);
    if (!$c) return;
    $pair = hg_pair($c['caller'], $c['callee']); $chatId = 'dm_' . $pair[0] . '_' . $pair[1];
    $now = (int)round(microtime(true) * 1000);
    if (!hg_row($pdo, 'hg_chats', $chatId)) {
        $chat = ['id' => $chatId, 'type' => 'dm', 'participants' => $pair, 'createdAt' => $now];
        $pdo->prepare('REPLACE INTO hg_chats (id, updated_at, data) VALUES (?, ?, ?)')->execute([$chatId, $now, json_encode($chat, JSON_UNESCAPED_UNICODE)]);
        hg_log($pdo, 'hg_chats', $chatId);
    }
    $result = $c['result'] === 'blocked' ? 'missed' : $c['result'];   // блокировку звонящему не раскрываем
    $msg = ['id' => 'callmsg_' . $id, 'chatId' => $chatId, 'senderId' => $c['caller'], 'timestamp' => $now,
        'text' => 'Звонок', 'quiet' => $result !== 'missed',
        'callInfo' => ['result' => $result, 'video' => (int)$c['video'], 'duration' => (int)$c['duration']]];
    hg_ensure_destroy_col($pdo);
    $pdo->prepare('REPLACE INTO hg_messages (id, ts, data, destroy_at) VALUES (?, ?, ?, NULL)')
        ->execute([$msg['id'], $now, hg_seal(json_encode($msg, JSON_UNESCAPED_UNICODE))]);
    hg_log($pdo, 'hg_messages', $msg['id']);
}
function hg_log_call(PDO $pdo, string $id, array $d) {
    $now = (int)round(microtime(true) * 1000);
    $from = (string)($d['from'] ?? ''); $to = (string)($d['to'] ?? ''); $status = (string)($d['status'] ?? '');
    if ($status === 'ringing') {
        $u = hg_row($pdo, 'hg_users', $to);
        $result = in_array($from, (array)($u['hgSettings']['blockedUsers'] ?? []), true) ? 'blocked' : 'ringing';
        $pdo->prepare('INSERT IGNORE INTO hg_call_log (id, caller, callee, video, result, created_at) VALUES (?, ?, ?, ?, ?, ?)')
            ->execute([$id, $from, $to, empty($d['isVideo']) ? 0 : 1, $result, $now]);
    } elseif ($status === 'active') {
        $pdo->prepare("UPDATE hg_call_log SET result = 'answered', answered_at = ? WHERE id = ? AND result = 'ringing'")->execute([$now, $id]);
    } elseif (in_array($status, ['declined', 'missed', 'busy', 'ended'], true)) {
        // сообщение в чат пишем один раз: когда звонок впервые получает итог
        $up = $pdo->prepare("UPDATE hg_call_log SET result = ? WHERE id = ? AND result = 'ringing'");
        $up->execute([$status === 'declined' ? 'declined' : 'missed', $id]);
        $done = $up->rowCount() > 0;
        $up = $pdo->prepare("UPDATE hg_call_log SET duration = GREATEST(1, FLOOR((? - answered_at) / 1000)) WHERE id = ? AND result = 'answered' AND duration = 0");
        $up->execute([$now, $id]);
        $blocked = $pdo->prepare("SELECT 1 FROM hg_call_log WHERE id = ? AND result = 'blocked'"); $blocked->execute([$id]);
        $exists = $pdo->prepare('SELECT 1 FROM hg_messages WHERE id = ?'); $exists->execute(['callmsg_' . $id]);
        if ($done || $up->rowCount() > 0 || ($blocked->fetchColumn() && !$exists->fetchColumn())) hg_call_message($pdo, $id);
    }
}
if ($action === 'calls') {
    if ($me === '') hg_deny('Войдите в аккаунт', 401);
    // звонящий пропал, не завершив вызов — это пропущенный
    $st = $pdo->prepare("SELECT id FROM hg_call_log WHERE (caller = ? OR callee = ?) AND result = 'ringing' AND created_at < ?");
    $st->execute([$me, $me, (time() - 90) * 1000]);
    foreach ($st->fetchAll(PDO::FETCH_COLUMN) as $cid) {
        $up = $pdo->prepare("UPDATE hg_call_log SET result = 'missed' WHERE id = ? AND result = 'ringing'"); $up->execute([$cid]);
        if ($up->rowCount()) hg_call_message($pdo, (string)$cid);
    }
    $b = $pdo->prepare("SELECT id FROM hg_call_log WHERE callee = ? AND result = 'blocked'"); $b->execute([$me]);
    $blockedCalls = $b->fetchAll(PDO::FETCH_COLUMN);
    $pdo->prepare('DELETE FROM hg_calls WHERE updated_at < ?')->execute([(time() - 3600) * 1000]);
    $list = [];
    foreach ($pdo->query('SELECT data FROM hg_calls') as $r) {
        $d = json_decode($r['data'], true);
        if ($d && (($d['from'] ?? '') === $me || ($d['to'] ?? '') === $me) && !in_array($d['id'] ?? '', $blockedCalls, true)) $list[] = $d;
    }
    hg_out(['ok' => true, 'calls' => $list]);
}

$col = (string)($body['collection'] ?? ''); $id = trim((string)($body['id'] ?? ''));
if (!in_array($col, array_merge($ALLOWED, ['hg_calls']), true) || $id === '' || strlen($id) > 120) hg_deny('Invalid collection or id', 400);
if (!in_array($action, ['set', 'update', 'delete'], true)) hg_deny('Unknown action', 400);
if ($me === '') hg_deny('Войдите в аккаунт заново', 401);
$in = $action === 'set' ? ($body['data'] ?? null) : ($action === 'update' ? ($body['patch'] ?? null) : []);
if (!is_array($in)) hg_deny('Invalid payload', 400);

$pdo->beginTransaction();
$s = $pdo->prepare("SELECT data FROM `$col` WHERE id = ? FOR UPDATE"); $s->execute([$id]); $raw0 = $s->fetchColumn();
$cur = $raw0 === false ? null : hg_open($raw0);
if ($raw0 !== false && $cur === null) hg_deny('Запись повреждена', 500);
if ($cur === null && $action !== 'set') { $pdo->commit(); hg_out(['ok' => true]); }
$new = $action === 'update' ? array_merge($cur, $in) : $in;
// время «был в сети» ставит сервер: часы на устройствах могут врать
if ($col === 'hg_users' && (string)$id === $me && $action !== 'delete' && isset($in['lastSeenAt'])) $new['lastSeenAt'] = time() * 1000;
if ($cur !== null && $action !== 'delete') {
    $new = hg_merge($cur, $new, $me, $col === 'hg_posts' && ($isAdmin || ($cur['authorId'] ?? '') === $me));
} elseif ($col === 'hg_messages' || $col === 'hg_posts') {
    unset($new['reactions'], $new['views'], $new['likes'], $new['comments'], $new['poll']['votes']);
    if (array_key_exists('poll', $new) && !$new['poll']) unset($new['poll']);
}
$changed = [];
foreach ($new as $k => $v) if (($cur[$k] ?? null) !== $v) $changed[] = $k;
if ($action === 'set' && $cur) $changed = array_merge($changed, array_keys(array_diff_key($cur, $new)));
$only = fn(array $ok) => !array_diff($changed, $ok);

if ($col === 'hg_users') {
    if ($action === 'delete' || ($id !== $me && !$isAdmin)) hg_deny();
    if (!$isAdmin) foreach (['id', 'email', 'role', 'badges', 'banned', 'customTitle'] as $k) {
        if (isset($cur[$k])) $new[$k] = $cur[$k]; else unset($new[$k]);
    }
    // Premium-функции: на сервере, а не только в интерфейсе
    $uPrem = $isAdmin || hg_is_premium($cur);
    if (!$uPrem) {
        if (($new['status'] ?? '') === 'invisible') $new['status'] = 'online';
        unset($new['privacy']);
        if (isset($new['avatarUrl']) && is_string($new['avatarUrl']) && hg_is_animated($new['avatarUrl'])) hg_deny('Анимированный аватар доступен в Premium', 402);
    } elseif (isset($new['privacy'])) {
        $new['privacy'] = ['hideLastSeen' => !empty($new['privacy']['hideLastSeen'])];
    }
    if (isset($new['hgSettings']) && is_array($new['hgSettings'])) {
        $lim = $uPrem ? HG_PREM : HG_FREE;
        foreach (['chatFolders' => 'folders', 'replyTemplates' => 'templates', 'pinnedChats' => 'pins'] as $sk => $lk)
            if (isset($new['hgSettings'][$sk]) && is_array($new['hgSettings'][$sk])) $new['hgSettings'][$sk] = array_slice(array_values($new['hgSettings'][$sk]), 0, $lim[$lk]);
    }
} elseif ($col === 'hg_chats') {
    $saved = strpos($id, 'saved_only_') === 0;
    if ($saved && $id !== 'saved_only_' . $me) hg_deny();
    if ($saved) $new = array_merge($new, ['isSavedChat' => true, 'privateSaved' => true, 'ownerId' => $me, 'participants' => [$me]]);
    elseif ($cur === null) {
        if (($new['type'] ?? '') === 'dm') { if (!in_array($me, $new['participants'] ?? [], true) || count($new['participants']) > 2) hg_deny(); }
        else { hg_check_invitees($pdo, (array)($new['members'] ?? []), $me, $isAdmin); $new = array_merge($new, ['ownerId' => $me, 'admins' => [$me], 'badges' => []]); }
    } elseif (!$isAdmin) {
        if (($cur['type'] ?? '') === 'dm') {
            if (!hg_member($cur, $me) || array_intersect($changed, ['type', 'participants'])) hg_deny();
        } elseif (hg_manager($cur, $me)) {
            hg_check_invitees($pdo, array_diff((array)($new['members'] ?? []), (array)($cur['members'] ?? [])), $me, $isAdmin);
            if (array_intersect($changed, ['type', 'badges']) || (($cur['ownerId'] ?? '') !== $me && ($action === 'delete' || in_array('ownerId', $changed, true)))) hg_deny();
        } else {
            // обычный участник может только вступить в публичный чат или выйти
            $a = $cur['members'] ?? []; $b = $new['members'] ?? [];
            $join = !empty($cur['isPublic']) && array_values(array_diff($b, $a)) === [$me] && !array_diff($a, $b);
            $leave = array_values(array_diff($a, $b)) === [$me] && !array_diff($b, $a);
            if ($action !== 'update' || !$only(['members', 'admins', 'muted']) || !($join || $leave) || array_diff($new['admins'] ?? [], $cur['admins'] ?? []) || ($join && array_intersect($changed, ['admins', 'muted']))) hg_deny();
        }
    }
} elseif ($col === 'hg_messages') {
    $chatId = (string)(($cur ?? $new)['chatId'] ?? '');
    $chat = hg_row($pdo, 'hg_chats', $chatId);
    $own = $cur !== null && ($cur['senderId'] ?? '') === $me;
    $mine = $chatId === 'saved_only_' . $me;
    if (!$mine && !hg_visible($chat, $me)) hg_deny();
    if ($cur !== null) { if (isset($cur['destroyAt'])) $new['destroyAt'] = $cur['destroyAt']; else unset($new['destroyAt']); }
    elseif (isset($new['destroyAt'])) {
        if (!$isAdmin && !hg_is_premium($meUser)) unset($new['destroyAt']);
        else { $nowMs = time() * 1000; $new['destroyAt'] = min(max((int)$new['destroyAt'], $nowMs + 5000), $nowMs + 7 * 86400000); }
    }
    if ($cur === null) {
        if (!$mine && (!hg_member($chat, $me) || in_array($me, $chat['muted'] ?? [], true) || ((($chat['type'] ?? '') === 'channel' || !empty($chat['adminsOnly'])) && !hg_manager($chat, $me) && !$isAdmin))) hg_deny();
        $new['senderId'] = $me;
        if (strlen((string)($new['fileAttachment']['url'] ?? '')) > 960000) hg_deny('Максимальный размер файла — 700 КБ', 413);
    } elseif ($action === 'delete') {
        if (!$own && !$isAdmin && !hg_manager($chat, $me)) hg_deny();
    } else {
        if (array_intersect($changed, ['chatId', 'senderId'])) hg_deny();
        if (!$own && !$isAdmin && !$only(['reactions', 'views', 'poll'])) hg_deny();
    }
} elseif ($col === 'hg_posts') {
    $own = $cur !== null && ($cur['authorId'] ?? '') === $me;
    if ($cur === null) $new['authorId'] = $me;
    elseif (!$own && !$isAdmin && ($action === 'delete' || !$only(['likes', 'comments', 'views', 'poll']))) hg_deny();
} else {
    if ($cur === null) $new['from'] = $me;
    elseif ((($cur['from'] ?? '') !== $me && ($cur['to'] ?? '') !== $me) || array_intersect($changed, ['from', 'to'])) hg_deny();
}

if ($action === 'delete') $pdo->prepare("DELETE FROM `$col` WHERE id = ?")->execute([$id]);
else {
    $json = json_encode(hg_clean($new), JSON_UNESCAPED_UNICODE);
    if ($col === 'hg_messages') $json = hg_seal($json);
    $ms = (int)round(microtime(true) * 1000);
    $tsCol = ($col === 'hg_messages' || $col === 'hg_posts') ? 'ts' : 'updated_at';
    $val = $tsCol === 'ts' ? (int)($new['timestamp'] ?? $ms) : $ms;
    if ($col === 'hg_messages') {
        hg_ensure_destroy_col($pdo);
        $da = (int)($new['destroyAt'] ?? 0);
        $pdo->prepare('REPLACE INTO hg_messages (id, ts, data, destroy_at) VALUES (?, ?, ?, ?)')->execute([$id, $val, $json, $da > 0 ? $da : null]);
    } else {
        $pdo->prepare("REPLACE INTO `$col` (id, $tsCol, data) VALUES (?, ?, ?)")->execute([$id, $val, $json]);
    }
}
$pdo->commit();
if ($col === 'hg_calls' && $action !== 'delete') hg_log_call($pdo, $id, $new);
if ($col !== 'hg_calls') hg_log($pdo, $col, $id);
hg_out(['ok' => true]);
