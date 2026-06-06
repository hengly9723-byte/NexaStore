<?php
// =============================================================
//  backend/config/db.php
//  Reusable PDO database connection — PostgreSQL version.
//  Adjust the constants below to match your PostgreSQL setup.
// =============================================================

define('DB_HOST',    'localhost');
define('DB_PORT',    '5432');        
define('DB_NAME',    'MyWebsite');   
define('DB_USER',    'postgres');    
define('DB_PASS',    'SH0972380788@'); 
class Database
{
    /** @var Database|null */
    private static ?Database $instance = null;

    /** @var PDO */
    private PDO $pdo;

    private function __construct()
    {
        // PostgreSQL DSN — pgsql driver instead of mysql
        $dsn = sprintf(
            'pgsql:host=%s;port=%s;dbname=%s',
            DB_HOST,
            DB_PORT,
            DB_NAME
        );

        $options = [
            PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES   => false,
        ];

        try {
            $this->pdo = new PDO($dsn, DB_USER, DB_PASS, $options);
        } catch (PDOException $e) {
            error_log('[DB Connection Error] ' . $e->getMessage());
            die("True Error: " . $e->getMessage());
        }
    }

    public static function getInstance(): Database
    {
        if (self::$instance === null) {
            self::$instance = new self();
        }
        return self::$instance;
    }

    public function getConnection(): PDO
    {
        return $this->pdo;
    }

    private function __clone() {}
    public function __wakeup(): void
    {
        throw new RuntimeException('Cannot unserialize a singleton.');
    }
}