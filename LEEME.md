# Caso 01 · Solicitudes de constancias

**Autor:** Roy Ordoñez  
**Stack:** PHP 8.1+, MySQL 8+, React 18 y Vite  
**Alcance:** API PHP con sesiones y PDO; interfaz React para estudiantes y Secretaría.

## Requisitos

- PHP 8.1 o superior con extensiones `pdo` y `pdo_mysql`.
- MySQL 8.0 o superior.
- Composer 2 y Node.js 18 o superior.

## Instalación en Windows / PowerShell

1. Crea el esquema y los datos ficticios desde la carpeta del proyecto:

   ```powershell
   Get-Content .\sql\01_esquema.sql | mysql -u root -p
   Get-Content .\sql\02_datos_demo.sql | mysql -u root -p
   ```

2. Crea la configuración local (no se sube a Git) y pon tus credenciales MySQL:

   ```powershell
   Copy-Item .\config\ejemplo.php .\config\config.local.php
   notepad .\config\config.local.php
   ```

3. Instala dependencias PHP y JavaScript:

   ```powershell
   composer install
   Set-Location .\vistas
   npm install
   ```

4. Abre dos terminales en la raíz del proyecto. En la primera, inicia PHP:

   ```powershell
   php -S 127.0.0.1:8000 -t public public/index.php
   ```

   En la segunda, inicia React:

   ```powershell
   Set-Location .\vistas
   npm run dev
   ```

5. Abre la dirección que muestra Vite (normalmente `http://localhost:5173`). El servidor Vite reenvía `/api` al servidor PHP local.

## Cuentas ficticias

| Rol | Usuario | Clave | Cuenta |
|---|---|---|---|
| Estudiante | `ana` | `12345` | EST-12 · Ana Ejemplo |
| Secretaría | `secretaria` | `12345` | SEC-01 · Secretaría |

Cambia las claves antes de usar datos reales. Las cuentas son solo para demostración académica.

## Reglas implementadas

- El estudiante autenticado se toma de la sesión; el cliente no puede indicar otro estudiante al registrar solicitudes.
- La lista de estudiante queda filtrada por el identificador de su sesión.
- Los tipos se consultan desde MySQL y solo se puede elegir un tipo activo.
- La regla de una solicitud pendiente por estudiante y tipo se valida en PHP bajo bloqueo transaccional y también se protege con una restricción única en MySQL. Una solicitud atendida conserva su fila histórica y libera el tipo para una nueva solicitud.
- Secretaría tiene rutas protegidas para consultar pendientes y marcar una solicitud como atendida.
- Las consultas de datos usan parámetros PDO; las escrituras requieren token CSRF.

## Estructura

- `public/`: punto de entrada de la API.
- `src/`: conexión, rutas, autenticación y reglas de negocio.
- `vistas/`: aplicación React.
- `sql/`: esquema y datos demostrativos.
- `config/ejemplo.php`: plantilla de conexión local.
- `evidencias.md`: guion para ejecutar y documentar las pruebas desde el navegador.

## Git y entrega

Inicia un repositorio en esta carpeta, registra el commit de entrega y publícalo en tu servicio Git:

```powershell
git init
git add .
git commit -m "Implementa solicitudes de constancias"
```

Incluye la URL real del repositorio en la entrega. El enlace y las capturas se agregan después de publicar y ejecutar las pruebas; no se inventan en este paquete.


## Avisos y documentos

La tabla 
otificaciones guarda avisos para Secretaría cuando llega una solicitud y para el estudiante cuando se atiende. En una instalación existente, aplica sql/03_notificaciones.sql. El portal revisa avisos periódicamente; la entrega es dentro del sistema, no por correo. El documento imprimible es un modelo demostrativo sin validez oficial.
