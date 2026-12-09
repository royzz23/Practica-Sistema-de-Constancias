<?php
declare(strict_types=1);
namespace Caso01\Api;

use PDO;
use PDOException;

final class Router
{
    public function __construct(private readonly PDO $db) {}

    public function dispatch(string $method, string $path): void
    {
        if ($method === 'GET' && $path === '/api/session') { $this->session(); return; }
        if ($method === 'POST' && $path === '/api/login') { $this->login(); return; }
        if ($method === 'POST' && $path === '/api/logout') { $this->logout(); return; }
        if ($method === 'GET' && $path === '/api/tipos') { $this->requireUser(); $this->tipos(); return; }
        if ($method === 'GET' && $path === '/api/solicitudes') { $this->requireStudent(); $this->solicitudes(); return; }
        if ($method === 'POST' && $path === '/api/solicitudes') { $this->requireStudent(); $this->crear(); return; }
        if ($method === 'GET' && $path === '/api/secretaria/pendientes') { $this->requireSecretary(); $this->pendientes(); return; }
        if ($method === 'GET' && $path === '/api/secretaria/solicitudes') { $this->requireSecretary(); $this->historialSecretaria(); return; }
        if ($method === 'PATCH' && preg_match('#^/api/secretaria/solicitudes/(\d+)/atender$#', $path, $m)) { $this->requireSecretary(); $this->atender((int)$m[1]); return; }
        if ($method === 'GET' && $path === '/api/notificaciones') { $this->requireUser(); $this->notificaciones(); return; }
        if ($method === 'PATCH' && preg_match('#^/api/notificaciones/(\d+)/leer$#', $path, $m)) { $this->requireUser(); $this->leerNotificacion((int)$m[1]); return; }
        if ($method === 'PATCH' && $path === '/api/notificaciones/leer-todas') { $this->requireUser(); $this->leerTodas(); return; }
        throw new ApiException('Recurso no encontrado.', 404);
    }

    private function json(): array
    {
        $data = json_decode(file_get_contents('php://input') ?: '', true);
        if (!is_array($data)) throw new ApiException('Envía datos JSON válidos.');
        return $data;
    }

    private function session(): void
    {
        $this->reply(['user' => $_SESSION['user'] ?? null, 'csrf' => $_SESSION['csrf'] ?? null]);
    }

    private function login(): void
    {
        $input = $this->json();
        $username = trim((string)($input['usuario'] ?? ''));
        $password = (string)($input['clave'] ?? '');
        $stmt = $this->db->prepare('SELECT id, codigo, nombre, usuario, password_hash, rol FROM usuarios WHERE usuario = ? AND activo = 1 LIMIT 1');
        $stmt->execute([$username]);
        $user = $stmt->fetch();
        if (!$user || !password_verify($password, $user['password_hash'])) throw new ApiException('Usuario o clave incorrectos.', 401);
        session_regenerate_id(true);
        unset($user['password_hash']);
        $_SESSION['user'] = $user;
        $_SESSION['csrf'] = bin2hex(random_bytes(32));
        $this->reply(['user' => $user, 'csrf' => $_SESSION['csrf']]);
    }

    private function logout(): void
    {
        $this->requireUser();
        $this->checkCsrf();
        $_SESSION = [];
        session_destroy();
        $this->reply(['ok' => true]);
    }

    private function tipos(): void
    {
        $stmt = $this->db->query('SELECT id, codigo, nombre FROM tipos_constancia WHERE activo = 1 ORDER BY nombre');
        $this->reply(['tipos' => $stmt->fetchAll()]);
    }

    private function solicitudes(): void
    {
        $stmt = $this->db->prepare("SELECT s.id, s.codigo, s.estado, s.created_at, s.atendida_at, CASE WHEN s.estado = 'Atendida' THEN CONCAT('CONST-', SUBSTRING(s.codigo, 5)) ELSE NULL END AS constancia_codigo, t.codigo AS tipo_codigo, t.nombre AS tipo_nombre FROM solicitudes s JOIN tipos_constancia t ON t.id = s.tipo_id WHERE s.estudiante_id = ? ORDER BY s.created_at DESC, s.id DESC");
        $stmt->execute([$_SESSION['user']['id']]);
        $this->reply(['solicitudes' => $stmt->fetchAll()]);
    }

    private function crear(): void
    {
        $this->checkCsrf();
        $input = $this->json();
        $typeId = filter_var($input['tipo_id'] ?? null, FILTER_VALIDATE_INT);
        if (!$typeId || $typeId < 1) throw new ApiException('Selecciona un tipo de constancia válido.');
        $this->db->beginTransaction();
        try {
            $lock = $this->db->prepare("SELECT id FROM usuarios WHERE id = ? AND rol = 'estudiante' FOR UPDATE");
            $lock->execute([$_SESSION['user']['id']]);
            if (!$lock->fetch()) throw new ApiException('La cuenta no corresponde a un estudiante.', 403);
            $type = $this->db->prepare('SELECT id, codigo, nombre FROM tipos_constancia WHERE id = ? AND activo = 1');
            $type->execute([$typeId]);
            $typeRow = $type->fetch();
            if (!$typeRow) throw new ApiException('El tipo de constancia ya no está disponible.');
            $pending = $this->db->prepare("SELECT id FROM solicitudes WHERE estudiante_id = ? AND tipo_id = ? AND estado = 'Pendiente' LIMIT 1");
            $pending->execute([$_SESSION['user']['id'], $typeId]);
            if ($pending->fetch()) throw new ApiException('Ya existe una solicitud pendiente de ese tipo.', 409);
            $code = 'SOL-' . date('ymd') . '-' . strtoupper(bin2hex(random_bytes(3)));
            $insert = $this->db->prepare("INSERT INTO solicitudes (codigo, estudiante_id, tipo_id, estado) VALUES (?, ?, ?, 'Pendiente')");
            $insert->execute([$code, $_SESSION['user']['id'], $typeId]);
            $id = (int)$this->db->lastInsertId();
            $message = $_SESSION['user']['nombre'] . ' (' . $_SESSION['user']['codigo'] . ') solicitó ' . $typeRow['nombre'] . '. Código ' . $code . '.';
            $notify = $this->db->prepare("INSERT INTO notificaciones (destinatario_rol, destinatario_id, solicitud_id, titulo, mensaje) VALUES ('secretaria', NULL, ?, 'Nueva solicitud recibida', ?)");
            $notify->execute([$id, $message]);
            $this->db->commit();
            $this->reply(['solicitud' => ['id' => $id, 'codigo' => $code, 'estado' => 'Pendiente']], 201);
        } catch (ApiException $e) {
            if ($this->db->inTransaction()) $this->db->rollBack();
            throw $e;
        } catch (PDOException $e) {
            if ($this->db->inTransaction()) $this->db->rollBack();
            if ($e->getCode() === '23000') throw new ApiException('Ya existe una solicitud pendiente de ese tipo.', 409);
            throw $e;
        } catch (\Throwable $e) {
            if ($this->db->inTransaction()) $this->db->rollBack();
            throw $e;
        }
    }

    private function pendientes(): void
    {
        $stmt = $this->db->query("SELECT s.id, s.codigo, s.created_at, u.codigo AS estudiante_codigo, u.nombre AS estudiante_nombre, t.codigo AS tipo_codigo, t.nombre AS tipo_nombre FROM solicitudes s JOIN usuarios u ON u.id = s.estudiante_id JOIN tipos_constancia t ON t.id = s.tipo_id WHERE s.estado = 'Pendiente' ORDER BY s.created_at, s.id");
        $this->reply(['solicitudes' => $stmt->fetchAll()]);
    }

    private function historialSecretaria(): void
    {
        $stmt = $this->db->query("SELECT s.id, s.codigo, s.estado, s.created_at, s.atendida_at, CASE WHEN s.estado = 'Atendida' THEN CONCAT('CONST-', SUBSTRING(s.codigo, 5)) ELSE NULL END AS constancia_codigo, u.codigo AS estudiante_codigo, u.nombre AS estudiante_nombre, t.codigo AS tipo_codigo, t.nombre AS tipo_nombre FROM solicitudes s JOIN usuarios u ON u.id = s.estudiante_id JOIN tipos_constancia t ON t.id = s.tipo_id ORDER BY s.created_at DESC, s.id DESC");
        $this->reply(['solicitudes' => $stmt->fetchAll()]);
    }

    private function atender(int $id): void
    {
        $this->checkCsrf();
        $this->db->beginTransaction();
        try {
            $lookup = $this->db->prepare("SELECT s.id, s.codigo, s.estudiante_id FROM solicitudes s WHERE s.id = ? AND s.estado = 'Pendiente' FOR UPDATE");
            $lookup->execute([$id]);
            $request = $lookup->fetch();
            if (!$request) throw new ApiException('La solicitud no existe o ya fue atendida.', 404);
            $update = $this->db->prepare("UPDATE solicitudes SET estado = 'Atendida', atendida_at = CURRENT_TIMESTAMP WHERE id = ? AND estado = 'Pendiente'");
            $update->execute([$id]);
            $certificateCode = 'CONST-' . substr($request['codigo'], 4);
            $message = 'Secretaría generó tu constancia modelo ' . $certificateCode . '. Ya está disponible en el portal para imprimir o guardar como PDF.';
            $notify = $this->db->prepare("INSERT INTO notificaciones (destinatario_rol, destinatario_id, solicitud_id, titulo, mensaje) VALUES ('estudiante', ?, ?, 'Tu constancia está disponible', ?)");
            $notify->execute([$request['estudiante_id'], $id, $message]);
            $this->db->commit();
            $this->reply(['ok' => true, 'constancia_codigo' => $certificateCode]);
        } catch (\Throwable $e) {
            if ($this->db->inTransaction()) $this->db->rollBack();
            throw $e;
        }
    }

    private function notificaciones(): void
    {
        $role = $_SESSION['user']['rol'];
        $userId = (int)$_SESSION['user']['id'];
        $stmt = $this->db->prepare('SELECT id, solicitud_id, titulo, mensaje, leida, created_at FROM notificaciones WHERE destinatario_rol = ? AND (destinatario_id IS NULL OR destinatario_id = ?) ORDER BY created_at DESC, id DESC LIMIT 50');
        $stmt->execute([$role, $userId]);
        $this->reply(['notificaciones' => $stmt->fetchAll()]);
    }

    private function leerNotificacion(int $id): void
    {
        $this->checkCsrf();
        $stmt = $this->db->prepare('UPDATE notificaciones SET leida = 1 WHERE id = ? AND destinatario_rol = ? AND (destinatario_id IS NULL OR destinatario_id = ?)');
        $stmt->execute([$id, $_SESSION['user']['rol'], $_SESSION['user']['id']]);
        $this->reply(['ok' => true]);
    }

    private function leerTodas(): void
    {
        $this->checkCsrf();
        $stmt = $this->db->prepare('UPDATE notificaciones SET leida = 1 WHERE destinatario_rol = ? AND (destinatario_id IS NULL OR destinatario_id = ?)');
        $stmt->execute([$_SESSION['user']['rol'], $_SESSION['user']['id']]);
        $this->reply(['ok' => true]);
    }

    private function requireUser(): void
    {
        if (empty($_SESSION['user'])) throw new ApiException('Inicia sesión para continuar.', 401);
    }

    private function requireStudent(): void
    {
        $this->requireUser();
        if ($_SESSION['user']['rol'] !== 'estudiante') throw new ApiException('Esta operación es solo para estudiantes.', 403);
    }

    private function requireSecretary(): void
    {
        $this->requireUser();
        if ($_SESSION['user']['rol'] !== 'secretaria') throw new ApiException('Esta operación es solo para Secretaría.', 403);
    }

    private function checkCsrf(): void
    {
        $provided = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
        if (empty($_SESSION['csrf']) || !hash_equals((string)$_SESSION['csrf'], $provided)) throw new ApiException('La sesión venció. Recarga la página e inténtalo otra vez.', 419);
    }

    private function reply(array $data, int $status = 200): void
    {
        http_response_code($status);
        echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    }
}