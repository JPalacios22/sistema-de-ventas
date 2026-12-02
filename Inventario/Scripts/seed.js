export function seed() {
  const date = new Date().toISOString();
  const productos = [
    ['TEC-001','Laptop Lenovo ThinkPad E14',875,690],['TEC-002','Monitor Dell 24 pulgadas',210,154],['ACC-001','Teclado inalámbrico Logitech',42,28],['ACC-002','Mouse ergonómico',24,14],['CAB-001','Cable HDMI 2 metros',12,5],['SER-001','Instalación y configuración',35,0]
  ].map(([codigo_sku,nombre,precio_unitario,costo_unitario],i)=>({id_producto:String(i+1),codigo_sku,nombre,descripcion:'Catálogo de demostración',tipo:i===5?'SERVICIO':'BIEN',precio_unitario,costo_unitario,tasa_iva:15,esta_activo:true}));
  return {
    session:{id_usuario:'9001',nombre_usuario:'ana.prueba',nombre:'Ana Prueba',rol:'Administrador demo',permisos:['CONSULTAR','GESTIONAR','APROBAR','REPORTAR']},
    negocio:{nombre:'Comercial Nexo · Demostración'},productos,
    almacenes:[{id_almacen:'1',codigo:'UIO-01',nombre:'Almacén principal',direccion:'Quito · Centro de distribución',activo:true},{id_almacen:'2',codigo:'GYE-01',nombre:'Sucursal Guayaquil',direccion:'Guayaquil · Av. de las Américas',activo:true}],
    kardex:[1,2,3,4,5].map((n,i)=>({id_kardex:String(n),id_producto:String(n),id_almacen:i===4?'2':'1',id_usuario_creador:'9001',fecha_apertura:date})),
    movimientos:[36,18,8,3,62].map((cantidad,i)=>({id_movimiento_inventario:String(i+1),id_kardex:String(i+1),id_usuario:'9001',id_reserva:null,id_devolucion:null,id_reposicion:null,id_detalle_venta:null,tipo_movimiento:'ENTRADA',motivo_movimiento:'INVENTARIO_INICIAL',cantidad,costo_unitario:productos[i].costo_unitario,observacion:'Saldo inicial de demostración',fecha_movimiento:date})),
    proveedores:[{id_proveedor:'1',nombre:'Distribuidora Andina S.A.'},{id_proveedor:'2',nombre:'Tecnología del Pacífico'}],
    clientes:[{id_cliente:'1',nombre:'María Ortega'},{id_cliente:'2',nombre:'Empresa Rosero Cía. Ltda.'}],
    ventas:[{id_venta:'1',id_cliente:'1',referencia:'VEN-000001'}],
    detalles_venta:[{id_detalle_venta:'1',id_venta:'1',id_producto:'1',cantidad:2}],
    facturas:[{id_factura:'1',id_venta:'1',referencia:'001-001-000000001'}],
    garantias:[{id_garantia:'1',id_venta:'1',id_factura:'1',referencia:'GAR-000001'}],
    operaciones_contables:[],reportes_catalogo:[{id_reportes_catalogo:'4',id_modulo:'1',codigo_reporte:'REP-INV-001',nombre_reporte:'Crear Kardex Físico y Valorado',activo:true}],
    reposiciones:[],reservas:[],devoluciones:[],auditoria:[]
  };
}
