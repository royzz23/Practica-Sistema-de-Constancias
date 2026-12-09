<?php
declare(strict_types=1);
namespace Caso01\Api;

use RuntimeException;

final class ApiException extends RuntimeException
{
    public function __construct(string $message, public readonly int $statusCode = 400) { parent::__construct($message); }
}
