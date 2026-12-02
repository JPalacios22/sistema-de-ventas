# Contrato frontend/API para sistema_ventas

Este documento define endpoints requeridos; **no son endpoints existentes ni implementados por esta entrega frontend**. La API debe usar acceso parametrizado a MySQL, sesiones autenticadas y transacciones. El host ASP.NET existente solo sirve los archivos frontend. Configurar `Scripts/config.js` con `mode: 'api'` y `apiBase: '/api'` al disponer del servidor.

## Transporte y sesión

JSON UTF-8, IDs BIGINT como strings, DECIMAL como números JSON de hasta 2 decimales y booleanos normalizados de tinyint. El servidor trabaja con decimal, nunca con flotantes para contabilidad. Datetimes ISO 8601 UTC; configurar conexión MySQL en UTC. La página usa `credentials: include`: servir la API en el mismo origen o configurar CORS con origen explícito y cookies seguras. No guardar contraseñas ni credenciales DB en frontend.

`GET /api/inventario/contexto` responde `Contexto` de `Scripts/models.d.ts`: session, negocio, almacenes, productos, kardex, stock, movimientos con saldos, reposiciones/reservas/devoluciones con detalles, proveedores, clientes, ventas, facturas, garantías, catálogo de reportes y auditoría resumida. Se usa una instantánea consistente; para grandes volúmenes este contrato agregado deberá evolucionar con paginación antes de producción. `csrf_token` debe contener el token anti-CSRF de sesión. Mapear permisos efectivos del módulo 1 a CONSULTAR, GESTIONAR, APROBAR, REPORTAR. No asumir que existe una tabla de asignación rol-permiso si no está en el esquema; esa resolución corresponde al servicio compartido.

Los nombres `referencia`, `nombre` de terceros, `rol`, `negocio.nombre`, `garantia.id_venta`, `auditoria.fecha` y `auditoria.accion` son proyecciones DTO, no columnas nuevas. Resolver persona/cliente/proveedor, negocio y rol mediante sus relaciones SQL. Resolver garantía → factura → venta. Auditoría proyecta los nombres reales de `auditoria_espejo` al resumen de UI.

## Endpoints y cuerpos

| Método y ruta bajo /api | Cuerpo / respuesta |
|---|---|
| GET `/inventario/contexto` | `Contexto` completo, sin contraseñas/hashes |
| POST `/inventario/almacenes` | `NuevoAlmacen`; servidor asigna ID |
| PUT `/inventario/almacenes/{id}` | `NuevoAlmacen` con id; verificar coincidencia con ruta |
| POST `/inventario/productos` | `NuevoProducto` |
| PUT `/inventario/productos/{id}` | `NuevoProducto` con id |
| POST `/inventario/movimientos` | `{id_producto,id_almacen,tipo_movimiento,motivo_movimiento,cantidad,costo_unitario,observacion}`; resolver/crear kardex, no aceptar saldos ni usuario del cliente |
| POST `/inventario/reposiciones` | `NuevaReposicion`; cabecera PENDIENTE y detalles en una transacción |
| POST `/inventario/reposiciones/{id}/aprobar` | `{observacion}`; PENDIENTE → APROBADA |
| POST `/inventario/reposiciones/{id}/rechazar` | `{observacion}`; PENDIENTE → RECHAZADA |
| POST `/inventario/reposiciones/{id}/recibir` | `{observacion}`; APROBADA → RECIBIDA y movimientos ENTRADA/COMPRA |
| POST `/inventario/reservas` | `NuevaReserva`; cabecera ACTIVA y detalles |
| POST `/inventario/reservas/{id}/consumir` | `{observacion}`; ACTIVA no vencida → CONSUMIDA y SALIDA/VENTA |
| POST `/inventario/reservas/{id}/cancelar` | `{observacion}`; ACTIVA no vencida → CANCELADA |
| POST `/inventario/reservas/{id}/expirar` | `{observacion}`; ACTIVA vencida → EXPIRADA |
| POST `/inventario/devoluciones` | `NuevaDevolucion`; estado PENDIENTE |
| POST `/inventario/devoluciones/{id}/aprobar` | `{observacion}`; PENDIENTE → APROBADA y entrada solo si reintegrar_stock |
| POST `/inventario/devoluciones/{id}/rechazar` | `{observacion}`; PENDIENTE → RECHAZADA |
| GET `/inventario/trazabilidad/{tipo}/{id}` | `{origen,id,documento,venta,facturas,garantias,operaciones_contables}`; tipos reposicion/reserva/devolucion/detalle_venta/venta/garantia |
| POST `/reportes/REP-INV-001/ejecuciones` | `{id_modulo:'1',filtros:{desde,hasta,id_producto,id_almacen}}` → array de VMovimiento + valor_movimiento |

Ejemplo de reposición:

```json
{"id_proveedor":"9001","observacion":"Reposición semanal","detalles":[{"id_producto":"9001","id_almacen":"9001","cantidad":10,"costo_unitario":20.50}]}
```

Las creaciones/transiciones responden 200/201 con JSON o 204 sin cuerpo. Se vuelve a consultar contexto después del comando. Reportes debe comprobar catálogo activo, módulo, permiso y filtros; crear `reporte`/`filtro_reporte` según el contrato compartido y devolver filas, no una URL arbitraria. No se genera un balance contable FIFO/promedio: `valor_movimiento` es entrada positiva/salida negativa × cantidad × costo. Usar la vista completa antes de aplicar rango de fechas para conservar saldos anteriores.

## Invariantes transaccionales del servidor

1. Obtener el usuario autenticado y permisos; asignar id_usuario, solicita, aprueba y registra desde sesión. Rechazar campos de identidad o estados no permitidos del cliente.
2. Validar CHECK, longitudes, códigos únicos con collation del servidor, referencias, producto BIEN y almacén activo. Cantidades int > 0; costos/precios decimal(15,2) >= 0; IVA decimal(5,2) 0–100.
3. Bloquear kardex y documentos afectados en orden estable con SELECT FOR UPDATE. Crear kardex de forma segura ante concurrencia respetando UNIQUE producto/almacén. Verificar stock disponible dentro de la misma transacción y coordinar también escritores de Ventas.
4. Recalcular reservas vigentes y validar venta/cliente. Consumo cambia estado y registra salida atómicamente, considerando que se libera su propia reserva. Una reserva vinculada a venta no puede duplicar una salida ya registrada por Ventas: ese servicio debe compartir el mismo flujo idempotente. El movimiento del consumo referencia id_reserva; no enviar además id_detalle_venta por CHECK de origen único.
5. Recibir reposición una sola vez y reintegrar devolución aprobada solo una vez; volver a validar cantidad vendida y devoluciones acumuladas bajo bloqueo. Un movimiento tiene como máximo uno de id_reserva/id_reposicion/id_devolucion/id_detalle_venta. No modificar directamente v_stock/v_existencia o saldos calculados.
6. Enviar `X-Idempotency-Key` por comando y guardar resultado en servidor para evitar duplicados de transporte. Un error de red tiene resultado incierto: la UI pide actualizar antes de reintentar. La UI genera una clave nueva por acción, por lo que el servidor también debe proteger las transiciones y el registro duplicado de documentos con su política propia.
7. Registrar auditoría en la misma conexión/transacción con usuario_aplicacion, id_usuario_aplicacion, ip_origen, motivo. El navegador envía X-Audit-Reason codificado con encodeURIComponent y X-CSRF-Token. Decodificar motivo, limitar longitud y obtener identidad/IP de sesión/conexión o proxy confiable; no confiar en headers arbitrarios de usuario/IP. Adaptar la escritura a la infraestructura real de auditoría: la presencia de la tabla no prueba que los triggers estén instalados.
8. Nunca ejecutar una importación del dump desde el frontend. No insertar, editar ni borrar auditoria_espejo desde el cliente. No borrar entidades con historial: usar activación/desactivación y respetar ON DELETE RESTRICT.

## Errores

Responder `application/problem+json` con `{type,title,status,detail,code,errors?}`; mensajes sin SQL interno ni secretos. 401 sesión expirada, 403 permiso/CSRF, 409 conflicto de estado/stock/UNIQUE o FK RESTRICT (MySQL 1451/1452/1062), 422 CHECK/datos inválidos (3819). La UI muestra detail y conserva el formulario para corregir. Deben revalidarse todos los comandos aunque el botón estuviera habilitado.
