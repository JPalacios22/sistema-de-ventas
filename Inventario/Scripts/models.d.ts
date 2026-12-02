/** BIGINT se transporta como string para no perder precisión en JavaScript. */
export type Id = string;
/** DECIMAL se recibe como número JSON normalizado; el backend calcula con decimal. */
export type Decimal = number;
export interface Almacen { id_almacen:Id; codigo:string; nombre:string; direccion:string|null; activo:boolean }
export interface Producto { id_producto:Id; codigo_sku:string; nombre:string; descripcion:string|null; tipo:'BIEN'|'SERVICIO'; precio_unitario:Decimal; costo_unitario:Decimal; tasa_iva:Decimal; esta_activo:boolean }
export interface VProducto extends Producto { stock_disponible:number }
export interface Kardex { id_kardex:Id; id_producto:Id; id_almacen:Id; id_usuario_creador:Id; fecha_apertura:string }
export interface Existencia { id_kardex:Id; id_producto:Id; id_almacen:Id; stock_fisico:number; stock_reservado:number }
export interface Stock extends Existencia { stock_disponible:number }
export interface Movimiento { id_movimiento_inventario:Id; id_kardex:Id; id_usuario:Id; id_reserva:Id|null; id_devolucion:Id|null; id_reposicion:Id|null; id_detalle_venta:Id|null; tipo_movimiento:'ENTRADA'|'SALIDA'; motivo_movimiento:string; cantidad:number; costo_unitario:Decimal; observacion:string|null; fecha_movimiento:string }
export interface VMovimiento extends Movimiento { saldo_anterior:number; saldo_posterior:number }
export interface DetalleBase { id_producto:Id; id_almacen:Id; cantidad:number }
export interface DetalleReposicion extends DetalleBase { id_detalle_reposicion:Id; id_reposicion:Id; costo_unitario:Decimal }
export interface DetalleReserva extends DetalleBase { id_detalle_reserva:Id; id_reserva:Id }
export interface DetalleDevolucion extends DetalleBase { id_detalle_devolucion:Id; id_devolucion:Id; condicion_producto:string|null; reintegrar_stock:boolean }
/** Estados de reposición/devolución son una política API, no un CHECK del dump. */
export interface Reposicion { id_reposicion:Id; id_usuario_solicita:Id; id_usuario_aprueba:Id|null; id_proveedor:Id|null; fecha_solicitud:string; estado:'PENDIENTE'|'APROBADA'|'RECIBIDA'|'RECHAZADA'; observacion:string|null; detalles:DetalleReposicion[] }
export interface Reserva { id_reserva:Id; id_usuario:Id; id_cliente:Id; id_venta:Id|null; fecha_reserva:string; fecha_expiracion:string|null; estado:'ACTIVA'|'CONSUMIDA'|'CANCELADA'|'EXPIRADA'; observacion:string|null; detalles:DetalleReserva[] }
export interface Devolucion { id_devolucion:Id; id_usuario_registra:Id; id_usuario_aprueba:Id|null; id_venta:Id|null; id_garantia:Id|null; tipo_devolucion:string|null; estado:'PENDIENTE'|'APROBADA'|'RECHAZADA'; motivo:string|null; fecha_devolucion:string; detalles:DetalleDevolucion[] }
export type Permiso = 'CONSULTAR'|'GESTIONAR'|'APROBAR'|'REPORTAR';
export interface Session { id_usuario:Id; nombre_usuario:string; nombre:string; rol:string; permisos:Permiso[] }
export interface ReferenciaProveedor { id_proveedor:Id; nombre:string }
export interface ReferenciaCliente { id_cliente:Id; nombre:string }
export interface ReferenciaVenta { id_venta:Id; id_cliente:Id; referencia:string }
export interface ReferenciaFactura { id_factura:Id; id_venta:Id; referencia:string }
export interface ReferenciaGarantia { id_garantia:Id; id_factura:Id; id_venta:Id; referencia:string }
export interface AuditoriaResumen { fecha:string; usuario_aplicacion:string; id_usuario_aplicacion:Id; accion:string; motivo:string }
export interface ReporteCatalogo { id_reportes_catalogo:Id; id_modulo:Id; codigo_reporte:string; nombre_reporte:string; activo:boolean }
export interface Contexto {
  csrf_token?:string; session:Session; negocio:{nombre:string}; productos:Producto[]; almacenes:Almacen[]; kardex:Kardex[]; stock:Stock[]; movimientos:VMovimiento[];
  reposiciones:Reposicion[]; reservas:Reserva[]; devoluciones:Devolucion[]; proveedores:ReferenciaProveedor[]; clientes:ReferenciaCliente[]; ventas:ReferenciaVenta[]; facturas:ReferenciaFactura[]; garantias:ReferenciaGarantia[]; reportes_catalogo:ReporteCatalogo[]; auditoria:AuditoriaResumen[];
}
export interface FiltrosReporte { id_producto:Id|null; id_almacen:Id|null; desde:string|null; hasta:string|null }
export type NuevoProducto = Omit<Producto,'id_producto'> & {id_producto?:Id};
export type NuevoAlmacen = Omit<Almacen,'id_almacen'> & {id_almacen?:Id};
export type NuevaReposicion = Pick<Reposicion,'id_proveedor'|'observacion'> & {detalles:Omit<DetalleReposicion,'id_detalle_reposicion'|'id_reposicion'>[]};
export type NuevaReserva = Pick<Reserva,'id_cliente'|'id_venta'|'fecha_expiracion'|'observacion'> & {detalles:DetalleBase[]};
export type NuevaDevolucion = Pick<Devolucion,'id_venta'|'id_garantia'|'tipo_devolucion'|'motivo'> & {detalles:Omit<DetalleDevolucion,'id_detalle_devolucion'|'id_devolucion'>[]};
/** Extensión conceptual no persistible en producto; requiere futuro contrato separado. */
export interface VarianteUnidadAdapter { id_producto:Id; variante?:{sku:string; nombre:string}; unidad?:{codigo_unico:string; estado:string; caracteristicas:string} }
export interface InventoryService {
  snapshot():Promise<Contexto>;
  command(command:'producto',payload:NuevoProducto):Promise<unknown>;
  command(command:'almacen',payload:NuevoAlmacen):Promise<unknown>;
  command(command:'reposicion',payload:NuevaReposicion):Promise<unknown>;
  command(command:'reserva',payload:NuevaReserva):Promise<unknown>;
  command(command:'devolucion',payload:NuevaDevolucion):Promise<unknown>;
  command(command:'aprobar'|'rechazar'|'recibir'|'consumir'|'cancelar'|'expirar',payload:{kind:'reposiciones'|'reservas'|'devoluciones';id:Id;observacion?:string}):Promise<unknown>;
  command(command:'movimiento',payload:DetalleBase & {tipo_movimiento:'ENTRADA'|'SALIDA';motivo_movimiento:'AJUSTE'|'INVENTARIO_INICIAL';costo_unitario:Decimal;observacion:string}):Promise<unknown>;
  report(filters:FiltrosReporte):Promise<(VMovimiento & {valor_movimiento:number})[]>;
  trace(kind:string,id:Id):Promise<unknown>;
}
