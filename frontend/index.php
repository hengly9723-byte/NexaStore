<?php
// Router for PHP built-in server
$requested_file = __DIR__ . parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);

// If it's a real file/directory, serve it
if (file_exists($requested_file)) {
    // For directories, serve index.html
    if (is_dir($requested_file)) {
        $requested_file = $requested_file . '/index.html';
    }
    
    // Serve the file
    if (file_exists($requested_file)) {
        return false; // Let PHP's built-in server serve the file
    }
}

// Otherwise, serve index.html (for single-page app routing)
include 'index.html';
