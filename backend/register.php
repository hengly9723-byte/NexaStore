<?php
// =============================================================
//  backend/register.php
//  User Registration API
// =============================================================

declare(strict_types=1);

require_once __DIR__ . '/config/cors.php';
require_once __DIR__ . '/config/db.php';
require_once __DIR__ . '/config/session.php';

header("Access-Control-Allow-Origin: http://127.0.0.1:5500");
header("Access-Control-Allow-Credentials: true");
header("Access-Control-Allow-Methods: POST, OPTIONS");
header("Access-Control-Allow-Headers: Content-Type");
header("Content-Type: application/json; charset=UTF-8");

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(204);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    sendResponse(405, ['success' => false, 'message' => 'Method not allowed. Use POST.']);
}

function sendResponse(int $statusCode, array $payload): void {
    http_response_code($statusCode);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE);
    exit;
}

function getRequestBody(): array {
    $raw = file_get_contents('php://input');
    if (empty($raw)) return [];
    $decoded = json_decode($raw, true);
    if (json_last_error() !== JSON_ERROR_NONE) {
        sendResponse(400, ['success' => false, 'message' => 'Invalid JSON payload.']);
    }
    return $decoded ?? [];
}

try {
    $pdo = Database::getInstance()->getConnection();
} catch (RuntimeException $e) {
    sendResponse(503, ['success' => false, 'message' => $e->getMessage()]);
}

$body = getRequestBody();

$username = trim($body['username'] ?? '');
$email = trim($body['email'] ?? '');
$password = $body['password'] ?? '';

// Validation
$errors = [];

if (empty($username)) {
    $errors[] = 'Username is required.';
} elseif (strlen($username) < 3) {
    $errors[] = 'Username must be at least 3 characters.';
} elseif (strlen($username) > 50) {
    $errors[] = 'Username must not exceed 50 characters.';
} elseif (!preg_match('/^[a-zA-Z0-9_]+$/', $username)) {
    $errors[] = 'Username can only contain letters, numbers, and underscores.';
}

if (empty($email)) {
    $errors[] = 'Email is required.';
} elseif (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
    $errors[] = 'Please enter a valid email address.';
}

if (empty($password)) {
    $errors[] = 'Password is required.';
} elseif (strlen($password) < 6) {
    $errors[] = 'Password must be at least 6 characters.';
}

if (!empty($errors)) {
    sendResponse(422, ['success' => false, 'message' => implode(' ', $errors)]);
}

try {
    // Check if email already exists
    $stmt = $pdo->prepare('SELECT id FROM users WHERE email = :email');
    $stmt->execute([':email' => $email]);
    if ($stmt->fetch()) {
        sendResponse(409, ['success' => false, 'message' => 'Email already registered.']);
    }
    
    // Check if username already exists
    $stmt = $pdo->prepare('SELECT id FROM users WHERE username = :username');
    $stmt->execute([':username' => $username]);
    if ($stmt->fetch()) {
        sendResponse(409, ['success' => false, 'message' => 'Username already taken.']);
    }
    
    // Hash password and insert user
    $passwordHash = password_hash($password, PASSWORD_DEFAULT);
    
    $stmt = $pdo->prepare(
        'INSERT INTO users (username, email, password_hash, role) 
         VALUES (:username, :email, :password_hash, :role)'
    );
    $stmt->execute([
        ':username' => $username,
        ':email' => $email,
        ':password_hash' => $passwordHash,
        ':role' => 'user'
    ]);
    
    $userId = (int) $pdo->lastInsertId();
    
    // Auto-login after registration
    $_SESSION['user_id'] = $userId;
    $_SESSION['username'] = $username;
    $_SESSION['email'] = $email;
    $_SESSION['role'] = 'user';
    $_SESSION['logged_in'] = true;
    
    sendResponse(201, [
        'success' => true,
        'message' => 'Registration successful!',
        'data' => [
            'id' => $userId,
            'username' => $username,
            'email' => $email,
            'role' => 'user'
        ]
    ]);
    
} catch (PDOException $e) {
    error_log('[Register Error] ' . $e->getMessage());
    sendResponse(500, ['success' => false, 'message' => 'Registration failed. Please try again.']);
}
?>