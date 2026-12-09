<?php
declare(strict_types=1);

use Caso01\Api\ApiException;
use Caso01\Api\Router;
use Caso01\Config\Database;

require dirname(__DIR__) . '/vendor/autoload.php';

$localConfig = dirname(__DIR__) . '/config/config.local.php';
$config = require (is_file($localConfig) ? $localConfig : dirname(__DIR__) . '/config/ejemplo.php');
$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
if ($origin !== '' && hash_equals((string)$config['app']['allowed_origin'], $origin)) {
    header('Access-Control-Allow-Origin: ' . $origin);
    header('Access-Control-Allow-Credentials: true');
    header('Vary: Origin');
}
header('Access-Control-Allow-Headers: Content-Type, X-CSRF-Token');
header('Access-Control-Allow-Methods: GET, POST, PATCH, OPTIONS');
header('Content-Type: application/json; charset=utf-8');
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') { http_response_code(204); exit; }

session_name((string)$config['app']['session_name']);
session_set_cookie_params(['httponly' => true, 'secure' => !empty($_SERVER['HTTPS']), 'samesite' => 'Lax']);
session_start();

try {
    $router = new Router(Database::connect($config['db']));
    $router->dispatch($_SERVER['REQUEST_METHOD'], parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH) ?: '/');
} catch (ApiException $e) {
    http_response_code($e->statusCode);
    echo json_encode(['error' => $e->getMessage()], JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    error_log((string)$e);
    http_response_code(500);
    echo json_encode(['error' => 'Ocurrió un error interno. Revisa la configuración y los registros del servidor.'], JSON_UNESCAPED_UNICODE);
}
