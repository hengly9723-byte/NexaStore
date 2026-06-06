<?php
// backend/config/cors.php

// Define allowed origins
$allowedOrigins = ['http://localhost:8000', 'http://127.0.0.1:8000'];

// Get the origin from the request header
$origin = $_SERVER['HTTP_ORIGIN'] ?? '';

// If the request origin is in our allowed list, send the header
if (in_array($origin, $allowedOrigins, true)) {
    header("Access-Control-Allow-Origin: $origin");
}

// Allow cookies/sessions to be sent
header("Access-Control-Allow-Credentials: true");

// Set allowed headers and methods
header("Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With");
header("Access-Control-Allow-Methods: GET, POST, OPTIONS, PUT, DELETE");

// Handle the preflight OPTIONS request
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(204);
    exit;
}
?>