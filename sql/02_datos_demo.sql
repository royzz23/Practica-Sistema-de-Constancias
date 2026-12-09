USE caso01_constancias_roy;

INSERT INTO usuarios (codigo, nombre, usuario, password_hash, rol) VALUES
('EST-12', 'Ana Ejemplo', 'ana', '$2y$12$8.sOWaU6LtAjbDgIh8BU7.7V35nYwAz1jscr0.iJduoCNYQcyjB.u', 'estudiante'),
('SEC-01', 'Secretaría', 'secretaria', '$2y$12$8.sOWaU6LtAjbDgIh8BU7.7V35nYwAz1jscr0.iJduoCNYQcyjB.u', 'secretaria')
ON DUPLICATE KEY UPDATE nombre = VALUES(nombre), password_hash = VALUES(password_hash);

INSERT INTO tipos_constancia (codigo, nombre) VALUES
('REG', 'Estudios regulares'),
('MAT', 'Matrícula')
ON DUPLICATE KEY UPDATE nombre = VALUES(nombre), password_hash = VALUES(password_hash);

INSERT INTO solicitudes (codigo, estudiante_id, tipo_id, estado)
SELECT 'SOL-DEMO-REG', u.id, t.id, 'Pendiente'
FROM usuarios u JOIN tipos_constancia t ON t.codigo = 'REG'
WHERE u.usuario = 'ana'
AND NOT EXISTS (SELECT 1 FROM solicitudes s WHERE s.codigo = 'SOL-DEMO-REG');
