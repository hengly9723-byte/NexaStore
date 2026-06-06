<?php
// =============================================================
//  backend/index.php
//  REST API entry point — PostgreSQL compatible version.
//  WITH AUTHENTICATION PROTECTION
// =============================================================

// Add this to the very top of every PHP file that you call via AJAX
$allowedOrigins = ['http://localhost:8000', 'http://127.0.0.1:8000'];
$origin = $_SERVER['HTTP_ORIGIN'] ?? '';

if (in_array($origin, $allowedOrigins, true)) {
    header("Access-Control-Allow-Origin: $origin");
}
header("Access-Control-Allow-Credentials: true");
header("Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With");
header("Access-Control-Allow-Methods: GET, POST, DELETE, OPTIONS");

// 2. Handle the "Preflight" OPTIONS request
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(204);
    exit;
}

// 3. NOW it is safe to require your configs
require_once __DIR__ . '/config/session.php';
require_once __DIR__ . '/config/db.php';;

// ... rest of your code (debug block, isAdmin, routes, etc.)

// Helper function to check if user is admin
function isAdmin(): bool
{
    return isset($_SESSION['logged_in']) &&
        $_SESSION['logged_in'] === true &&
        isset($_SESSION['role']) &&
        $_SESSION['role'] === 'admin';
}

error_log('SESSION: ' . print_r($_SESSION, true));
error_log('isAdmin: ' . (isAdmin() ? 'true' : 'false'));

if (isset($_GET['debug'])) {
    header('Content-Type: application/json');
    echo json_encode([
        'session' => $_SESSION,
        'isAdmin' => isAdmin()
    ]);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(204);
    exit;
}

// -------------------------------------------------------------
//  2. Helpers
// -------------------------------------------------------------
function sendResponse(int $statusCode, array $payload): void
{
    http_response_code($statusCode);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function getRequestBody(): array
{
    $raw = file_get_contents('php://input');
    if (empty($raw)) return [];

    $decoded = json_decode($raw, true);
    if (json_last_error() !== JSON_ERROR_NONE) {
        sendResponse(400, ['success' => false, 'message' => 'Invalid JSON payload.']);
    }

    return $decoded ?? [];
}

// -------------------------------------------------------------
//  3. Database connection
// -------------------------------------------------------------
try {
    $pdo = Database::getInstance()->getConnection();
} catch (RuntimeException $e) {
    sendResponse(503, ['success' => false, 'message' => $e->getMessage()]);
}

// -------------------------------------------------------------
//  4. Route by HTTP Method
// -------------------------------------------------------------
$method = $_SERVER['REQUEST_METHOD'];

switch ($method) {

    // ---------------------------------------------------------
    //  GET — Return all products, newest first (PUBLIC - no auth needed)
    // ---------------------------------------------------------
    case 'GET':
        try {
            $stmt = $pdo->prepare(
                'SELECT id, name, price, image_url, created_at
                   FROM products
                  ORDER BY created_at DESC'
            );
            $stmt->execute();
            $products = $stmt->fetchAll();

            $products = array_map(function (array $row): array {
                $row['id']    = (int)   $row['id'];
                $row['price'] = (float) $row['price'];
                return $row;
            }, $products);

            sendResponse(200, ['success' => true, 'data' => $products]);
        } catch (PDOException $e) {
            error_log('[GET Error] ' . $e->getMessage());
            sendResponse(500, ['success' => false, 'message' => 'Database connection failed. Please try again later.']);
        }
        break;

    // ---------------------------------------------------------
    //  POST — Insert a new product (ADMIN ONLY)
    // ---------------------------------------------------------
    case 'POST':
        // 🔒 ADMIN CHECK - Only admins can add products
        if (!isAdmin()) {
            sendResponse(403, ['success' => false, 'message' => 'Admin access required to add products.']);
        }

        $body = getRequestBody();

        $name      = trim($body['name']      ?? '');
        $price     = $body['price']           ?? null;
        $image_url = trim($body['image_url'] ?? '');

        $errors = [];
        if ($name === '')                                              $errors[] = 'Product name is required.';
        elseif (strlen($name) > 255)                               $errors[] = 'Name must not exceed 255 characters.';
        if ($price === null || $price === '')                         $errors[] = 'Price is required.';
        elseif (!is_numeric($price) || (float)$price < 0)            $errors[] = 'Price must be a non-negative number.';
        if ($image_url === '')                                         $errors[] = 'Image URL is required.';
        elseif (filter_var($image_url, FILTER_VALIDATE_URL) === false) $errors[] = 'Image URL must be a valid URL.';

        if (!empty($errors)) {
            sendResponse(422, ['success' => false, 'message' => implode(' ', $errors)]);
        }

        try {
            // PostgreSQL: use RETURNING id to get the new row's id
            $stmt = $pdo->prepare(
                'INSERT INTO products (name, price, image_url)
                 VALUES (:name, :price, :image_url)
                 RETURNING id'
            );
            $stmt->execute([
                ':name'      => $name,
                ':price'     => round((float)$price, 2),
                ':image_url' => $image_url,
            ]);

            // PostgreSQL RETURNING gives us the id directly from the result
            $newId = (int) $stmt->fetchColumn();

            $fetch = $pdo->prepare(
                'SELECT id, name, price, image_url, created_at
                   FROM products WHERE id = :id'
            );
            $fetch->execute([':id' => $newId]);
            $newProduct = $fetch->fetch(PDO::FETCH_ASSOC);
            $newProduct['id']    = (int)   $newProduct['id'];
            $newProduct['price'] = (float) $newProduct['price'];

            sendResponse(201, [
                'success' => true,
                'message' => 'Product added successfully.',
                'data'    => $newProduct,
            ]);
        } catch (PDOException $e) {
            error_log('[POST Error] ' . $e->getMessage());
            sendResponse(500, ['success' => false, 'message' => $e->getMessage()]);
        }
        break;

    // ---------------------------------------------------------
    //  DELETE — Remove a product by id (ADMIN ONLY)
    // ---------------------------------------------------------
    case 'DELETE':
        // 🔒 ADMIN CHECK - Only admins can delete products
        if (!isAdmin()) {
            sendResponse(403, ['success' => false, 'message' => 'Admin access required to delete products.']);
        }

        $body = getRequestBody();
        $id   = $body['id'] ?? null;

        if ($id === null || !ctype_digit((string)$id) || (int)$id <= 0) {
            sendResponse(422, ['success' => false, 'message' => 'A valid product id is required.']);
        }

        $id = (int)$id;

        try {
            $check = $pdo->prepare('SELECT id FROM products WHERE id = :id');
            $check->execute([':id' => $id]);

            if ($check->fetch() === false) {
                sendResponse(404, ['success' => false, 'message' => 'Product not found.']);
            }

            $stmt = $pdo->prepare('DELETE FROM products WHERE id = :id');
            $stmt->execute([':id' => $id]);

            sendResponse(200, [
                'success' => true,
                'message' => "Product #{$id} deleted successfully.",
            ]);
        } catch (PDOException $e) {
            error_log('[DELETE Error] ' . $e->getMessage());
            sendResponse(500, ['success' => false, 'message' => 'Failed to delete product.']);
        }
        break;

    default:
        sendResponse(405, [
            'success' => false,
            'message' => 'Method not allowed. Supported: GET, POST, DELETE.',
        ]);
        break;
}
