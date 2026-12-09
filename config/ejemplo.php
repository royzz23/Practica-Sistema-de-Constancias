<?php
// Copia este archivo como config.local.php y completa los datos de tu MySQL.
return [
    'db' => [
        'host' => '127.0.0.1',
        'port' => 3306,
        'database' => 'caso01_constancias_roy',
        'username' => 'root',
        'password' => '',
        'charset' => 'utf8mb4',
    ],
    'app' => [
        'session_name' => 'caso01_session',
        'allowed_origin' => 'http://localhost:5173',
    ],
];
