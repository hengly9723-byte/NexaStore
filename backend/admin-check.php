<?php
// =============================================================
//  backend/admin-check.php
//  Check if user is admin (for protecting admin routes)
// =============================================================

require_once __DIR__ . '/config/session.php';

header("Access-Control-Allow-Origin: http://127.0.0.1:5500");
header("Access-Control-Allow-Credentials: true");
header("Access-Control-Allow-Methods: GET, OPTIONS");
header("Access-Control-Allow-Headers: Content-Type");
header("Content-Type: application/json; charset=UTF-8");

function sendResponse(int $statusCode, array $payload): void {
    http_response_code($statusCode);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE);
    exit;
}

if (!isset($_SESSION['logged_in']) || $_SESSION['logged_in'] !== true) {
    sendResponse(401, [
        'success' => false,
        'admin' => false,
        'message' => 'Please login first.'
    ]);
}

if ($_SESSION['role'] !== 'admin') {
    sendResponse(403, [
        'success' => false,
        'admin' => false,
        'message' => 'Access denied. Admin privileges required.'
    ]);
}

sendResponse(200, [
    'success' => true,
    'admin' => true,
    'data' => [
        'username' => $_SESSION['username'],
        'role' => $_SESSION['role']
    ]
]);
?>