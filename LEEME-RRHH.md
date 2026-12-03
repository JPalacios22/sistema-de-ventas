# Módulo de Recursos Humanos

Interfaz web ASP.NET Web Forms conectada al esquema `bd_talento_humano`.

## Conexión a MySQL

El servidor, puerto, base de datos, usuario y contraseña se configuran en `Web.config` para la conexión local a `MySQL80`. En un servidor compartido o de producción, reemplaza la contraseña de `Web.config` por una variable de entorno `RH_MYSQL_PASSWORD` y usa una cuenta MySQL con los permisos necesarios.

La pantalla lee los datos reales de MySQL. Para registrar un colaborador, la base debe tener al menos un registro en `CARGO`, `DEPARTAMENTO` y `HORARIO_LABORAL`. La asistencia, las vacaciones, los permisos y la nómina se muestran desde las tablas del esquema existente.

## Abrir la aplicación

Abre `Modulo_Recursos_Humanos.sln` en Visual Studio 2019 o posterior, restaura los paquetes NuGet, configura el proyecto `Modulo_Recursos_Humanos` como proyecto de inicio y presiona **F5**. La ruta predeterminada es `/Default.aspx`.

## Secciones

- Panel general con indicadores, incorporaciones y estructura del equipo.
- Directorio de colaboradores con búsqueda, perfil, alta, edición y exportación CSV.
- Consultas de asistencia, vacaciones, permisos e historial de nómina.
- Departamentos y cargos con el número de personas asignadas.
