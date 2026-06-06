<?php
// backend/checkout.php

// Corrected paths since checkout.php is directly inside the backend folder
require_once './config/db.php';
require_once './config/session.php';

// Ensure it's a POST request
if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(["success" => false, "message" => "Method not allowed"]);
    exit;
}

// Automatically detect your logged-in user variable name
$user_id = null;
if (isset($_SESSION['user_id'])) {
    $user_id = $_SESSION['user_id'];
} elseif (isset($_SESSION['id'])) {
    $user_id = $_SESSION['id'];
} elseif (isset($_SESSION['uid'])) {
    $user_id = $_SESSION['uid'];
}

// Ensure user is logged in
if (!$user_id) {
    http_response_code(401);
    echo json_encode([
        "success" => false, 
        "message" => "You must be logged in to purchase."
    ]);
    exit;
}

// ─── PLACED RIGHT HERE ────────────────────────────────────────────────
// This grabs the connection directly from your Database class setup!
try {
    $dbInstance = Database::getInstance()->getConnection();
} catch (Exception $e) {
    http_response_code(500);
    echo json_encode([
        "success" => false, 
        "message" => "Database connection failed: " . $e->getMessage()
    ]);
    exit;
}
// ─────────────────────────────────────────────────────────────────────

// Read JSON data sent from app.js
$input = json_decode(file_get_contents('php://input'), true);
$cart = $input['cart'] ?? []; 
$total_amount = $input['total_amount'] ?? 0;

if (empty($cart)) {
    http_response_code(400);
    echo json_encode(["success" => false, "message" => "Your cart is empty."]);
    exit;
}

try {
    // Start database transaction using the detected variable
    $dbInstance->beginTransaction();

    // 1. Insert main order record
    $stmt = $dbInstance->prepare("INSERT INTO orders (user_id, total_amount, status) VALUES (?, ?, 'completed')");
    $stmt->execute([$user_id, $total_amount]);
    
    // 2. Get the new order ID
    $order_id = $dbInstance->lastInsertId();

    // 3. Loop through cart items matching frontend keys
    $itemStmt = $dbInstance->prepare("INSERT INTO order_items (order_id, product_id, quantity, price_at_time) VALUES (?, ?, ?, ?)");
    
    foreach ($cart as $item) {
        $itemStmt->execute([
            $order_id, 
            $item['id'],     
            $item['qty'],    
            $item['price']   
        ]);
    }

    $dbInstance->commit();

    echo json_encode(["success" => true, "message" => "Order saved to database successfully!"]);

} catch (Exception $e) {
    // Only roll back if transaction is active
    if ($dbInstance->inTransaction()) {
        $dbInstance->rollBack();
    }
    http_response_code(500);
    echo json_encode(["success" => false, "message" => "Database error: " . $e->getMessage()]);
}
?>