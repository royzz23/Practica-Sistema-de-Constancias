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