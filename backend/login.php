<?php
// =============================================================
//  backend/login.php
//  User Login API
// =============================================================

declare(strict_types=1);

require_once __DIR__ . '/config/cors.php';
require_once __DIR__ . '/config/db.php';
require_once __DIR__ . '/config/session.php';

// Add this to the very top of every PHP file that you call via AJAX
header("Access-Control-Allow-Origin: http://127.0.0.1:5500");
header("Access-Control-Allow-Credentials: true");
header("Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With");
header("Access-Control-Allow-Methods: GET, POST, OPTIONS");

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    exit; // Stop here for pre-flight requests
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

$email = trim($body['email'] ?? '');
$password = $body['password'] ?? '';

// Validation
$errors = [];

if (empty($email)) {
    $errors[] = 'Email is required.';
} elseif (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
    $errors[] = 'Please enter a valid email address.';
}

if (empty($password)) {
    $errors[] = 'Password is required.';
}

if (!empty($errors)) {
    sendResponse(422, ['success' => false, 'message' => implode(' ', $errors)]);
}

try {
    // Find user by email
    $stmt = $pdo->prepare(
        'SELECT id, username, email, password_hash, role, is_active 
         FROM users 
         WHERE email = :email'
    );
    $stmt->execute([':email' => $email]);
    $user = $stmt->fetch();
    
    if (!$user) {
        sendResponse(401, ['success' => false, 'message' => 'Invalid email or password.']);
    }
    
    // Check if account is active
    if (!$user['is_active']) {
        sendResponse(401, ['success' => false, 'message' => 'Account is deactivated. Contact admin.']);
    }
    
    // Verify password
    if (!password_verify($password, $user['password_hash'])) {
        sendResponse(401, ['success' => false, 'message' => 'Invalid email or password.']);
    }
    
    // Update last login
    $stmt = $pdo->prepare('UPDATE users SET last_login = CURRENT_TIMESTAMP WHERE id = :id');
    $stmt->execute([':id' => $user['id']]);
    
    // Create session
    $_SESSION['user_id'] = $user['id'];
    $_SESSION['username'] = $user['username'];
    $_SESSION['email'] = $user['email'];
    $_SESSION['role'] = $user['role'];
    $_SESSION['logged_in'] = true;
    
    sendResponse(200, [
        'success' => true,
        'message' => 'Login successful!',
        'data' => [
            'id' => $user['id'],
            'username' => $user['username'],
            'email' => $user['email'],
            'role' => $user['role']
        ]
    ]);
    
} catch (PDOException $e) {
    error_log('[Login Error] ' . $e->getMessage());
    sendResponse(500, ['success' => false, 'message' => 'Login failed. Please try again.']);
}
?>