<?php
// CORS must be first
// Add this to the very top of every PHP file that you call via AJAX
header("Access-Control-Allow-Origin: http://127.0.0.1:5500");
header("Access-Control-Allow-Credentials: true");
header("Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With");
header("Access-Control-Allow-Methods: GET, POST, OPTIONS");

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    exit; // Stop here for pre-flight requests
}

require_once __DIR__ . '/config/session.php';
require_once __DIR__ . '/config/cors.php';

function sendResponse(int $statusCode, array $payload): void {
    http_response_code($statusCode);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE);
    exit;
}

if (isset($_SESSION['logged_in']) && $_SESSION['logged_in'] === true) {
    sendResponse(200, [
        'success' => true,
        'logged_in' => true,
        'data' => [
            'id'       => $_SESSION['user_id'],
            'username' => $_SESSION['username'],
            'email'    => $_SESSION['email'],
            'role'     => $_SESSION['role']
        ]
    ]);
} else {
    sendResponse(200, [
        'success' => true,
        'logged_in' => false,
        'data' => null
    ]);
}