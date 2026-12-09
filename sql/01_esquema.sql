CREATE DATABASE IF NOT EXISTS caso01_constancias_roy CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE caso01_constancias_roy;

CREATE TABLE IF NOT EXISTS usuarios (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    codigo VARCHAR(20) NOT NULL UNIQUE,
    nombre VARCHAR(120) NOT NULL,
    usuario VARCHAR(60) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    rol ENUM('estudiante','secretaria') NOT NULL,
    activo TINYINT(1) NOT NULL DEFAULT 1,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS tipos_constancia (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    codigo VARCHAR(12) NOT NULL UNIQUE,
    nombre VARCHAR(120) NOT NULL,
    activo TINYINT(1) NOT NULL DEFAULT 1
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS solicitudes (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    codigo VARCHAR(32) NOT NULL UNIQUE,
    estudiante_id BIGINT UNSIGNED NOT NULL,
    tipo_id BIGINT UNSIGNED NOT NULL,
    estado ENUM('Pendiente','Atendida') NOT NULL DEFAULT 'Pendiente',
    pendiente_tipo_id BIGINT UNSIGNED GENERATED ALWAYS AS (IF(estado = 'Pendiente', tipo_id, NULL)) STORED,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    atendida_at TIMESTAMP NULL DEFAULT NULL,
    CONSTRAINT fk_solicitudes_estudiante FOREIGN KEY (estudiante_id) REFERENCES usuarios(id),
    CONSTRAINT fk_solicitudes_tipo FOREIGN KEY (tipo_id) REFERENCES tipos_constancia(id),
    CONSTRAINT uq_una_pendiente_por_tipo UNIQUE (estudiante_id, pendiente_tipo_id),
    INDEX idx_solicitudes_estado (estado, created_at)
) ENGINE=InnoDB;

USE caso01_constancias_roy;
CREATE TABLE IF NOT EXISTS notificaciones (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    destinatario_rol ENUM('estudiante','secretaria') NOT NULL,
    destinatario_id BIGINT UNSIGNED NULL,
    solicitud_id BIGINT UNSIGNED NOT NULL,
    titulo VARCHAR(140) NOT NULL,
    mensaje VARCHAR(300) NOT NULL,
    leida TINYINT(1) NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_notificaciones_destinatario FOREIGN KEY (destinatario_id) REFERENCES usuarios(id) ON DELETE CASCADE,
    CONSTRAINT fk_notificaciones_solicitud FOREIGN KEY (solicitud_id) REFERENCES solicitudes(id) ON DELETE CASCADE,
    INDEX idx_notificaciones_bandeja (destinatario_rol, destinatario_id, leida, created_at)
) ENGINE=InnoDB;