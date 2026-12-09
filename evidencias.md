# Evidencias · Caso 01

**Estudiante:** Roy Ordoñez  
**Aplicación:** Solicitudes de constancias  
**Commit evaluado:** completar con el hash del commit publicado  
**Repositorio:** completar con el enlace Git publicado

Guarda una captura del navegador para cada prueba e insértala debajo del resultado. La salida debe mostrar la cuenta utilizada y la operación. Revisa también la consulta SQL indicada para acreditar el estado persistido.

## Prueba válida · RF2 y RF3

- **Cuenta:** Ana (EST-12), usuario `ana`.
- **Pasos:** iniciar sesión; elegir MAT · Matrícula; enviar la solicitud; revisar Actividad reciente.
- **Esperado:** la interfaz confirma un código nuevo y el estado Pendiente; la lista propia presenta la solicitud MAT.
- **Real:** pendiente de ejecutar en el navegador.
- **Estado posterior en MySQL:** debe existir una fila Pendiente para Ana y MAT; la solicitud REG original debe conservarse.
- **Validación de la regla:** la API usa el ID del estudiante de la sesión; la base de datos impone `uq_una_pendiente_por_tipo`.
- **Consulta de comprobación:**

  ```sql
  SELECT u.codigo AS estudiante, t.codigo AS tipo, s.codigo, s.estado
  FROM solicitudes s
  JOIN usuarios u ON u.id = s.estudiante_id
  JOIN tipos_constancia t ON t.id = s.tipo_id
  WHERE u.usuario = 'ana'
  ORDER BY s.id;
  ```

- **Captura/salida:** insertar evidencia aquí.

## Prueba de rechazo · RF2 y RNF2

- **Cuenta:** Ana (EST-12), misma sesión.
- **Pasos:** volver a elegir MAT y enviar otra vez.
- **Esperado:** la web informa que ya hay una solicitud pendiente de ese tipo; la primera MAT conserva su código y sigue siendo la única pendiente MAT de Ana.
- **Real:** pendiente de ejecutar en el navegador.
- **Estado posterior en MySQL:** una sola fila pendiente para Ana y MAT; su código es el de la primera prueba. La solicitud REG sigue en el historial.
- **Validación de la regla:** bloqueo transaccional por estudiante, búsqueda de duplicado y restricción única generada en MySQL; la operación rechazada revierte la transacción.
- **Consulta de comprobación:**

  ```sql
  SELECT u.codigo AS estudiante, t.codigo AS tipo, COUNT(*) AS pendientes,
         MIN(s.codigo) AS codigo_conservado
  FROM solicitudes s
  JOIN usuarios u ON u.id = s.estudiante_id
  JOIN tipos_constancia t ON t.id = s.tipo_id
  WHERE u.usuario = 'ana' AND t.codigo = 'MAT' AND s.estado = 'Pendiente'
  GROUP BY u.codigo, t.codigo;
  ```

- **Captura/salida:** insertar evidencia del mensaje de rechazo y la salida SQL.

## Prueba de Secretaría · RF4

- **Cuenta:** `secretaria`.
- **Pasos:** cerrar sesión de Ana; iniciar sesión como Secretaría; marcar una solicitud pendiente como atendida.
- **Esperado:** la solicitud desaparece de la bandeja de pendientes y queda como Atendida en el historial de la estudiante.
- **Real:** pendiente de ejecutar en el navegador.
- **Estado posterior en MySQL:** misma fila y código; estado Atendida y fecha `atendida_at` registrada.
- **Validación de la regla:** la ruta PATCH exige rol `secretaria` y actualiza solo una fila que aún esté Pendiente.
- **Captura/salida:** insertar evidencia aquí.

## Recomendación comprobada con IA

- **Sugerencia:** reforzar la regla de no duplicar pendientes con una restricción única en base de datos, además de la validación del servidor.
- **Comprobación:** el esquema define una columna generada que contiene el tipo solo cuando el estado es Pendiente y aplica una clave única por estudiante y tipo. La API también serializa la creación con una transacción y bloqueo por estudiante.
- **Ajuste realizado:** se mantiene NULL en la columna generada para solicitudes atendidas, por lo que quedan en el historial y se puede registrar otra solicitud del mismo tipo.
