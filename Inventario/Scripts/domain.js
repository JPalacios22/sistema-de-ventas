export const clone = value => structuredClone(value);
export function requireValue(condition, message) { if (!condition) throw new Error(message); }
export function quantity(value) { requireValue(Number.isInteger(value) && value > 0 && value <= 2147483647, 'La cantidad debe ser un entero positivo válido.'); }
export function money(value) { requireValue(Number.isFinite(value) && value >= 0 && value <= 9999999999999.99 && Math.abs(value * 100 - Math.round(value * 100)) < .01, 'El importe debe ser positivo o cero y tener hasta 2 decimales.'); }
export function stock(db, now = Date.now()) {
  return db.kardex.map(k => {
    const stock_fisico = db.movimientos.filter(m => m.id_kardex === k.id_kardex).reduce((s,m) => s + (m.tipo_movimiento === 'ENTRADA' ? m.cantidad : -m.cantidad), 0);
    const stock_reservado = db.reservas.filter(r => r.estado === 'ACTIVA' && (!r.fecha_expiracion || Date.parse(r.fecha_expiracion) > now)).flatMap(r => r.detalles).filter(d => d.id_producto === k.id_producto && d.id_almacen === k.id_almacen).reduce((s,d) => s + d.cantidad, 0);
    return { ...k, stock_fisico, stock_reservado, stock_disponible: stock_fisico - stock_reservado };
  });
}
export function ledger(db) {
  const balances = {};
  return [...db.movimientos].sort((a,b) => a.fecha_movimiento.localeCompare(b.fecha_movimiento) || Number(BigInt(a.id_movimiento_inventario) - BigInt(b.id_movimiento_inventario))).map(m => {
    const saldo_anterior = balances[m.id_kardex] || 0;
    const saldo_posterior = saldo_anterior + (m.tipo_movimiento === 'ENTRADA' ? m.cantidad : -m.cantidad);
    balances[m.id_kardex] = saldo_posterior;
    return {...m, saldo_anterior, saldo_posterior};
  });
}
const nextId = rows => String(rows.reduce((n,r) => Object.entries(r).filter(([k]) => /^id_/.test(k)).reduce((a,[,v]) => v && /^\d+$/.test(v) && BigInt(v) > a ? BigInt(v) : a, n), 0n) + 1n);
export function execute(db, command, payload, session) {
  const action = ['aprobar','recibir','rechazar'].includes(command) ? 'APROBAR' : 'GESTIONAR';
  requireValue(session.permisos.includes(action), 'No tiene permiso para ejecutar esta acción.');
  const now = new Date().toISOString();
  const text = (v,max,required=false) => requireValue(typeof v === 'string' && v.length <= max && (!required || v.trim().length > 0), `Texto obligatorio o longitud máxima excedida (${max}).`);
  const line = d => {
    quantity(d.cantidad);
    requireValue(db.productos.some(p => p.id_producto === d.id_producto && p.esta_activo && p.tipo === 'BIEN'), 'Seleccione un bien activo.');
    requireValue(db.almacenes.some(a => a.id_almacen === d.id_almacen && a.activo), 'Seleccione un almacén activo.');
    if (d.costo_unitario !== undefined) money(d.costo_unitario);
  };
  const available = d => stock(db).find(s => s.id_producto === d.id_producto && s.id_almacen === d.id_almacen)?.stock_disponible || 0;
  const movement = (d,type,reason,reference={}) => {
    line(d);
    if (type === 'SALIDA') requireValue(available(d) >= d.cantidad, 'Stock disponible insuficiente.');
    let k = db.kardex.find(k => k.id_producto === d.id_producto && k.id_almacen === d.id_almacen);
    if (!k) { k = {id_kardex:nextId(db.kardex),id_producto:d.id_producto,id_almacen:d.id_almacen,id_usuario_creador:session.id_usuario,fecha_apertura:now}; db.kardex.push(k); }
    db.movimientos.push({id_movimiento_inventario:nextId(db.movimientos),id_kardex:k.id_kardex,id_usuario:session.id_usuario,id_reserva:null,id_reposicion:null,id_devolucion:null,id_detalle_venta:null,...reference,tipo_movimiento:type,motivo_movimiento:reason,cantidad:d.cantidad,costo_unitario:d.costo_unitario ?? db.productos.find(p=>p.id_producto===d.id_producto).costo_unitario,observacion:payload.observacion || '',fecha_movimiento:now});
  };
  if (command === 'almacen' || command === 'producto') {
    const product = command === 'producto', rows = product ? db.productos : db.almacenes, key = product ? 'id_producto' : 'id_almacen', code = product ? 'codigo_sku' : 'codigo';
    text(payload[code],product ? 50 : 30,true); text(payload.nombre,product ? 150 : 100,true);
    requireValue(!rows.some(r => r[key] !== payload[key] && r[code].trim().toLocaleLowerCase() === payload[code].trim().toLocaleLowerCase()), 'El código ya existe.');
    if (product) { requireValue(['BIEN','SERVICIO'].includes(payload.tipo),'Tipo de producto inválido.'); money(payload.precio_unitario); money(payload.costo_unitario); money(payload.tasa_iva); requireValue(payload.tasa_iva <= 100,'El IVA debe estar entre 0 y 100.'); }
    else text(payload.direccion,250);
    const index = rows.findIndex(r => r[key] === payload[key]);
    if (payload[key]) requireValue(index >= 0,'Registro inexistente.');
    const value = {...payload,[key]:payload[key] || nextId(rows)};
    if (index < 0) rows.push(value); else rows[index] = value;
  } else if (command === 'movimiento') {
    requireValue(['ENTRADA','SALIDA'].includes(payload.tipo_movimiento),'Tipo inválido.');
    requireValue(['AJUSTE','INVENTARIO_INICIAL'].includes(payload.motivo_movimiento),'Use el flujo de origen para compras, ventas y devoluciones.');
    text(payload.observacion,255,true); movement(payload,payload.tipo_movimiento,payload.motivo_movimiento);
  } else if (['reposicion','reserva','devolucion'].includes(command)) {
    requireValue(payload.detalles?.length > 0,'Agregue al menos un detalle.');
    payload.detalles.forEach(line);
    const pairs = payload.detalles.map(d=>`${d.id_producto}/${d.id_almacen}`);
    requireValue(new Set(pairs).size === pairs.length,'No repita producto y almacén en el mismo documento.');
    text(payload.observacion || payload.motivo || '',255);
    if (command === 'reposicion') requireValue(db.proveedores.some(p=>p.id_proveedor===payload.id_proveedor),'Proveedor inválido.');
    if (command === 'reserva') {
      requireValue(db.clientes.some(c=>c.id_cliente===payload.id_cliente),'Cliente inválido.');
      requireValue(!payload.fecha_expiracion || Date.parse(payload.fecha_expiracion)>Date.now(),'La expiración debe ser futura.');
      payload.detalles.forEach(d=>requireValue(available(d)>=d.cantidad,'Stock insuficiente para reservar.'));
      if (payload.id_venta) requireValue(db.ventas.some(v=>v.id_venta===payload.id_venta && v.id_cliente===payload.id_cliente) && !db.reservas.some(r=>r.id_venta===payload.id_venta),'Venta inválida, cliente diferente o venta ya reservada.');
    }
    if (command === 'devolucion') {
      text(payload.motivo,255,true);
      requireValue(db.ventas.some(v=>v.id_venta===payload.id_venta),'Seleccione la venta de origen.');
      if (payload.id_garantia) requireValue(db.garantias.some(g=>g.id_garantia===payload.id_garantia && g.id_venta===payload.id_venta),'Garantía ajena a la venta.');
      payload.detalles.forEach(d=>{
        text(d.condicion_producto,30,true);
        const sold = db.detalles_venta.filter(v=>v.id_venta===payload.id_venta && v.id_producto===d.id_producto).reduce((s,v)=>s+v.cantidad,0);
        const returned = db.devoluciones.filter(r=>r.id_venta===payload.id_venta && r.estado!=='RECHAZADA').flatMap(r=>r.detalles).filter(x=>x.id_producto===d.id_producto).reduce((s,x)=>s+x.cantidad,0);
        const requested = payload.detalles.filter(x=>x.id_producto===d.id_producto).reduce((s,x)=>s+x.cantidad,0);
        requireValue(returned+requested<=sold,'La devolución supera las unidades vendidas o ya solicitadas.');
      });
    }
    const rows = db[command==='reposicion'?'reposiciones':command==='reserva'?'reservas':'devoluciones'];
    const id = nextId(rows), key = `id_${command}`;
    const detailKey=`id_detalle_${command}`;
    const firstDetailId=rows.flatMap(r=>r.detalles).reduce((n,d)=>BigInt(d[detailKey])>n?BigInt(d[detailKey]):n,0n)+1n;
    rows.push({...payload,[key]:id,estado:command==='reserva'?'ACTIVA':'PENDIENTE',...(command==='reposicion'?{id_usuario_solicita:session.id_usuario,id_usuario_aprueba:null,fecha_solicitud:now}:command==='reserva'?{id_usuario:session.id_usuario,fecha_reserva:now}:{id_usuario_registra:session.id_usuario,id_usuario_aprueba:null,fecha_devolucion:now}),detalles:payload.detalles.map((d,i)=>({...d,[detailKey]:String(firstDetailId+BigInt(i)),[key]:id}))});
  } else {
    const kind = payload.kind, rows = db[kind], key = {reposiciones:'id_reposicion',reservas:'id_reserva',devoluciones:'id_devolucion'}[kind];
    requireValue(rows && key,'Documento inválido.');
    const row = rows.find(r=>r[key]===payload.id); requireValue(row,'Documento inexistente.');
    if (kind==='reposiciones') {
      requireValue((command==='aprobar' && row.estado==='PENDIENTE') || (command==='recibir' && row.estado==='APROBADA') || (command==='rechazar' && row.estado==='PENDIENTE'),'Transición de reposición inválida.');
      row.estado=command==='aprobar'?'APROBADA':command==='recibir'?'RECIBIDA':'RECHAZADA'; row.id_usuario_aprueba=session.id_usuario;
      if (command==='recibir') row.detalles.forEach(d=>movement(d,'ENTRADA','COMPRA',{id_reposicion:row.id_reposicion}));
    } else if (kind==='reservas') {
      requireValue(row.estado==='ACTIVA','La reserva ya fue procesada.');
      const expired = row.fecha_expiracion && Date.parse(row.fecha_expiracion)<=Date.now();
      requireValue(['consumir','cancelar','expirar'].includes(command),'Acción inválida.');
      requireValue(command==='expirar'?expired:!expired,'La fecha no permite esta acción; actualice el estado de expiración.');
      row.estado=command==='consumir'?'CONSUMIDA':command==='cancelar'?'CANCELADA':'EXPIRADA';
      if (command==='consumir') row.detalles.forEach(d=>movement(d,'SALIDA','VENTA',{id_reserva:row.id_reserva}));
    } else {
      requireValue(row.estado==='PENDIENTE' && ['aprobar','rechazar'].includes(command),'Transición de devolución inválida.');
      row.estado=command==='aprobar'?'APROBADA':'RECHAZADA'; row.id_usuario_aprueba=session.id_usuario;
      if (command==='aprobar') row.detalles.filter(d=>d.reintegrar_stock).forEach(d=>movement(d,'ENTRADA','DEVOLUCION',{id_devolucion:row.id_devolucion}));
    }
  }
  db.auditoria.push({fecha:now,usuario_aplicacion:session.nombre_usuario,id_usuario_aplicacion:session.id_usuario,motivo:payload.observacion || payload.motivo || command,accion:command});
  return db;
}
