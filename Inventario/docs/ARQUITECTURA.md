# Arquitectura y alcance

Se conserva la solución web ASP.NET Framework 4.7.2 aportada. IIS Express sirve un frontend modular HTML/CSS/JavaScript sin dependencias de runtime. Los DTOs TypeScript proporcionan los contratos de las tablas, vistas y comandos para IntelliSense o futuros clientes TypeScript. El JavaScript no tiene una compilación TypeScript obligatoria y no se presenta como verificado estáticamente.

```text
Inventario.slnx
Inventario/
  Inventario.csproj      proyecto web existente
  Web.config            documento inicial index.html
  index.html            shell accesible, navegación y diálogo
  Content/inventario.css diseño adaptable a escritorio y móvil
  Scripts/
    config.js           mock/API y umbrales visuales
    app.js              vistas, filtros, formularios, carga/error
    models.d.ts         DTOs fuertemente tipados
    services.js         transporte HTTP y persistencia mock
    domain.js           simulación transaccional de reglas
    seed.js             datos ficticios identificados como demo
  docs/                 arquitectura y contratos
  tests/domain.test.js  pruebas de invariantes de stock
  tools/serve.js        servidor local alternativo
```

La UI usa un servicio intercambiable: `snapshot`, `command`, `trace` y `report`. El mock clona el estado antes de aplicar cada comando: si falla un detalle, nada se guarda. Web Locks serializa las escrituras entre pestañas cuando está disponible; localStorage es únicamente una herramienta de demostración, sin garantías multiusuario. La API es la autoridad de autenticación, permisos, stock y transacciones en producción.

## Fuentes y diferencias resueltas

Se revisaron visualmente los tres diagramas PDF adjuntos. Los dos diagramas de clase modelan Producto, SubProducto, UnidadProducto, Existencia, Inventario, Reserva, Movimiento, Devolución y Reposición. El diagrama integrado presenta vínculos con Ventas, Reportes, RRHH, Contabilidad, Facturación y Clientes. El diagrama BDD incluye atributos propuestos que no coinciden con la versión final del SQL. Se priorizan siempre las definiciones finales del dump `SistemaVentasUnificado.sql`.

| Dominio de los diagramas | SQL real | Decisión del frontend |
|---|---|---|
| Inventario / ubicación | `almacen`, `kardex` | Almacén usa `codigo`, `nombre`, `direccion`, `activo`; kardex único por producto y almacén |
| Producto | `producto`, `v_producto` | `codigo_sku`, `precio_unitario`, `costo_unitario`, `tasa_iva`, `esta_activo`; BIEN/SERVICIO |
| Categoría, SubProducto y UnidadProducto | No hay tablas equivalentes en el dump | No se inventan columnas. `VarianteUnidadAdapter` documenta una extensión futura no persistible |
| Existencia | `v_existencia`, `v_stock` | No existe tabla editable de existencia; el stock resulta de movimientos y reservas activas no vencidas |
| Stock mínimo | No hay `stock_minimo` en `producto` | Umbrales visuales configurables (bajo 10, crítico 3), sin enviarlos a producto |
| Movimiento con saldos | `movimiento_inventario`, `v_movimiento_inventario` | Saldos son columnas calculadas por ventana en la vista; jamás se envían en comandos |
| Reposición y recepción | `reposicion`, `detalle_reposicion` | Cantidad única, sin `cantidad_recibida` ni `fecha_recepcion`; recepción total mediante acción API |
| Reserva | `reserva`, `detalle_reserva` | ACTIVA/CONSUMIDA/CANCELADA/EXPIRADA están limitados por CHECK; `id_venta` opcional y único |
| Devolución | `devolucion`, `detalle_devolucion` | Origen real: venta/garantía, no FK directa a cliente; condición y `reintegrar_stock` por detalle |
| Usuario, roles, RRHH | `usuario`, `rol`, `v_usuario`, `permiso_sistema`, `modulo_sistema` | Contexto resumido sin hashes; RRHH no tiene pantalla propia |
| Cliente/proveedor | `cliente`, `proveedor`, `persona` | DTOs selectores con nombre resuelto por API, no nuevas columnas SQL |
| Venta, factura, garantía | `venta`, `detalle_venta`, `factura`, `garantia` | Referencias de consulta; garantía obtiene su venta a través de la factura |
| Contabilidad/reportes | `operacion_contable`, `reportes_catalogo`, `reporte`, `filtro_reporte` | Consulta de trazabilidad y ejecución REP-INV-001, módulo 1 |
| Auditoría | `auditoria_espejo` | API proyecta nombres resumidos para UI; contexto autenticado y origen se resuelven en servidor |

## Flujos y reglas de pantalla

| Vista | Comportamiento y validación |
|---|---|
| Resumen | Disponibilidad, reservas, alertas y valor de referencia. Este valor es stock físico × costo de catálogo, no valoración contable |
| Almacenes | Crear/editar/desactivar, código único de hasta 30 caracteres; nombre 100 y dirección 250. No se ofrece eliminación física |
| Productos | Crear/editar/activar BIEN o SERVICIO, SKU único hasta 50, nombre 150, precio y costo >= 0, dos decimales, IVA 0–100 |
| Existencias | Consulta por producto/almacén; físico menos reservado. Un producto sin kardex no tiene filas de stock; un servicio no se mueve |
| Kardex | Orden fecha y luego ID, entrada/salida, costo, saldos y máximo un origen. Filtros después de calcular saldos completos |
| Movimiento manual | AJUSTE o INVENTARIO_INICIAL, observación requerida, cantidad int positiva, costo >= 0, sin descontar stock reservado. Otros orígenes se generan en sus flujos |
| Reposiciones | Proveedor y uno o más detalles. PENDIENTE → APROBADA → RECIBIDA; PENDIENTE → RECHAZADA. Solo recibir genera ENTRADA/COMPRA |
| Reservas | Cliente, venta opcional del mismo cliente, expiración futura opcional y detalles únicos por producto/almacén. ACTIVA → CONSUMIDA registra SALIDA; CANCELADA/EXPIRADA liberan sin entrada ficticia |
| Devoluciones | Venta de origen requerida por política UI aunque SQL permita null; garantía opcional debe corresponder. Verifica cantidad vendida menos devoluciones no rechazadas, condición y reintegro por detalle. Aprobar reintegra una sola vez |
| Reportes/auditoría | REP-INV-001 con fechas UTC, almacén y producto; CSV de movimientos y valor de cada movimiento. Auditoría de lectura; sin implementar contabilidad |

Los estados de reposición y devolución, la restricción de bienes activos, la disponibilidad no negativa, la venta obligatoria de devolución y el límite devuelto son **políticas de aplicación** propuestas: el dump no contiene CHECK para todos ellos. Deben confirmarse e implementarse en backend. Se excluyen recepción parcial, transferencias, valoración FIFO/promedio y variantes persistidas porque requieren contratos adicionales.

Las fechas se intercambian como ISO UTC y se muestran en America/Guayaquil. Los filtros diarios se etiquetan UTC. La expiración del formulario se interpreta con la zona local del navegador y se convierte a UTC. La disponibilidad excluye reservas vencidas aunque el estado todavía sea ACTIVA, igual que la vista SQL.

Los botones se deshabilitan por permiso. El backend debe volver a comprobar cada permiso. El cambio de usuario/rol demo no es un mecanismo de autenticación. La identidad activa se incluye en comandos simulados; en API se obtiene de la sesión autenticada.
