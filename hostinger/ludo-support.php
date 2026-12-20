<?php
declare(strict_types=1);
ini_set('display_errors', '0');
header('Content-Type: application/json');
header('Cache-Control: no-store');
function reject(int $status): void {
    http_response_code($status);
    exit('{}');
}
if ($_SERVER['REQUEST_METHOD'] !== 'POST') reject(405);
$time = $_SERVER['HTTP_X_LUDO_TIME'] ?? '';
$signature = $_SERVER['HTTP_X_LUDO_SIGNATURE'] ?? '';
if (!ctype_digit($time) || abs(time() - (int)$time) > 120 || strlen($signature) !== 64) reject(403);
$body = file_get_contents('php://input', false, null, 0, 2049);
if (strlen($body) > 2048) reject(413);
try {
    // Secret file lives one directory above public_html.
    $config = file(dirname(__DIR__) . '/ludo-private.txt', FILE_IGNORE_NEW_LINES);
    if (!$config || count($config) !== 2 || strlen($config[1]) < 32) reject(503);
    if (!hash_equals(hash_hmac('sha256', $time . '.' . $body, $config[1]), $signature)) reject(403);
    $data = json_decode($body, true, 8, JSON_THROW_ON_ERROR);
    $account = $data['account'] ?? '';
    if (!preg_match('/^[a-f0-9]{64}$/D', $account)) reject(400);
    $db = new PDO('mysql:host=localhost;dbname=u992986858_ludo;charset=utf8mb4',
        'u992986858_ludoapp', $config[0], [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_EMULATE_PREPARES => false
        ]);
    if ($data['action'] === 'grant') {
        if (!preg_match('/^cs_live_[A-Za-z0-9]{1,240}$/D', $data['checkout'] ?? '') ||
            !is_int($data['amount']) || $data['amount'] <= 0 || $data['currency'] !== 'gbp') reject(400);
        // Serialize first grants so concurrent deliveries cannot share the last spot.
        if ((int)$db->query("SELECT GET_LOCK('u992986858_ludo_founders', 3)")->fetchColumn() !== 1) reject(503);
        $db->exec('CREATE TABLE IF NOT EXISTS ludo_founders (
            account_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
            badge TINYINT UNSIGNED NOT NULL UNIQUE CHECK (badge BETWEEN 1 AND 100)
        ) ENGINE=InnoDB');
        $db->beginTransaction();
        $insert = $db->prepare('INSERT INTO ludo_supporters (account_hash,checkout_id,amount,currency)
            VALUES (?,?,?,?) ON DUPLICATE KEY UPDATE checkout_id=checkout_id');
        $insert->execute([$account, $data['checkout'], $data['amount'], 'gbp']);
        if ($insert->rowCount() === 1) {
            $next = 1 + (int)$db->query('SELECT MAX(badge) FROM ludo_founders')->fetchColumn();
            if ($next <= 100) {
                $db->prepare('INSERT INTO ludo_founders (account_hash,badge) VALUES (?,?)')->execute([$account,$next]);
            }
        }
        $db->commit();
        $db->query("SELECT RELEASE_LOCK('u992986858_ludo_founders')")->fetchColumn();
    } elseif ($data['action'] !== 'check') reject(400);
    $check = $db->prepare('SELECT 1 FROM ludo_supporters WHERE account_hash=?');
    $check->execute([$account]);
    $unlocked = (bool)$check->fetchColumn();
    $founder = null;
    if ($unlocked) {
        $badge = $db->prepare('SELECT badge FROM ludo_founders WHERE account_hash=?');
        $badge->execute([$account]);
        $founder = (int)$badge->fetchColumn() ?: null;
    }
    echo json_encode(['unlocked' => $unlocked, 'founder' => $founder]);
} catch (Throwable $e) {
    reject(503);
}
