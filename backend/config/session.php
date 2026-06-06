<?php
// =============================================================
//  backend/config/session.php
//  Session configuration - FIXED VERSION
// =============================================================

// Allow your frontend app to communicate and pass session cookies
header("Access-Control-Allow-Origin: http://localhost:5500"); 
header("Access-Control-Allow-Credentials: true");
header("Access-Control-Allow-Methods: POST, GET, OPTIONS, DELETE");
header("Access-Control-Allow-Headers: Content-Type, Access-Control-Allow-Headers, Authorization, X-Requested-With");

// Handle preflight OPTIONS request immediately
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit;
}

// Set session cookie parameters BEFORE starting the session
session_set_cookie_params([
    'lifetime' => 3600, // 1 hour
    'path' => '/',
    'secure' => false,  // Set to true if using HTTPS
    'httponly' => true,
    'samesite' => 'Lax' // Changed from 'None' to 'Lax' so HTTP localhost accepts it
]);

// Start session if not already started
if (session_status() === PHP_SESSION_NONE) {
    session_start();
}
?>