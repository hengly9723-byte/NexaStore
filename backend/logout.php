<?php
// =============================================================
//  backend/logout.php
//  User Logout API
// =============================================================

require_once __DIR__ . '/config/cors.php';
require_once __DIR__ . '/config/session.php';

header("Access-Control-Allow-Origin: http://127.0.0.1:5500");
header("Access-Control-Allow-Credentials: true");
header("Access-Control-Allow-Methods: POST, GET, OPTIONS");
header("Access-Control-Allow-Headers: Content-Type");
header("Content-Type: application/json; charset=UTF-8");

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(204);
    exit;
}

function sendResponse(int $statusCode, array $payload): void {
    http_response_code($statusCode);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE);
    exit;
}

// Destroy session
$_SESSION = [];
session_destroy();

sendResponse(200, ['success' => true, 'message' => 'Logged out successfully.']);
?>