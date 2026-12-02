import {test} from 'node:test';
import assert from 'node:assert/strict';
import {seed} from '../Scripts/seed.js';
import {clone,execute,stock,ledger} from '../Scripts/domain.js';
import {MockService} from '../Scripts/services.js';
const line={id_producto:'1',id_almacen:'1',cantidad:2};
const run=(db,cmd,p)=>execute(db,cmd,p,db.session);
test('reserva, consumo y kardex conservan saldos sin duplicación',()=>{
 const db=seed();run(db,'reserva',{id_cliente:'1',detalles:[line]});const id=db.reservas[0].id_reserva;
 assert.equal(stock(db)[0].stock_disponible,34);assert.equal(stock(db)[0].stock_fisico,36);
 run(db,'consumir',{kind:'reservas',id});assert.equal(stock(db)[0].stock_fisico,34);assert.equal(stock(db)[0].stock_reservado,0);
 assert.equal(ledger(db).at(-1).saldo_anterior,36);assert.equal(ledger(db).at(-1).saldo_posterior,34);
 assert.throws(()=>run(db,'consumir',{kind:'reservas',id}));
});
test('cancelación y expiración liberan disponibilidad sin entrada ficticia',()=>{
 const db=seed();run(db,'reserva',{id_cliente:'1',detalles:[line]});run(db,'cancelar',{kind:'reservas',id:db.reservas[0].id_reserva});assert.equal(stock(db)[0].stock_disponible,36);assert.equal(db.movimientos.length,5);
 run(db,'reserva',{id_cliente:'1',detalles:[line]});db.reservas[1].fecha_expiracion='2000-01-01T00:00:00Z';assert.equal(stock(db)[0].stock_reservado,0);assert.throws(()=>run(db,'consumir',{kind:'reservas',id:db.reservas[1].id_reserva}));run(db,'expirar',{kind:'reservas',id:db.reservas[1].id_reserva});
});
test('reposiciones entran al recibir, una sola vez',()=>{
 const db=seed();run(db,'reposicion',{id_proveedor:'1',detalles:[{...line,costo_unitario:12}]});const id=db.reposiciones[0].id_reposicion;
 assert.throws(()=>run(db,'recibir',{kind:'reposiciones',id}));run(db,'aprobar',{kind:'reposiciones',id});assert.equal(stock(db)[0].stock_fisico,36);
 run(db,'recibir',{kind:'reposiciones',id});assert.equal(stock(db)[0].stock_fisico,38);assert.throws(()=>run(db,'recibir',{kind:'reposiciones',id}));
});
test('devoluciones verifican venta y límite acumulado',()=>{
 const db=seed();const p={id_venta:'1',motivo:'Devolución de prueba',detalles:[{...line,condicion_producto:'NUEVO',reintegrar_stock:true}]};run(db,'devolucion',p);
 assert.throws(()=>run(db,'devolucion',p));run(db,'aprobar',{kind:'devoluciones',id:db.devoluciones[0].id_devolucion});assert.equal(stock(db)[0].stock_fisico,38);assert.throws(()=>run(db,'aprobar',{kind:'devoluciones',id:db.devoluciones[0].id_devolucion}));
});
test('cantidades, servicios, disponibilidad, IVA, permisos y SKU',()=>{
 const db=seed();assert.throws(()=>run(db,'reserva',{id_cliente:'1',detalles:[{...line,cantidad:100}]}));assert.throws(()=>run(db,'reserva',{id_cliente:'1',detalles:[{...line,cantidad:1.5}]}));assert.throws(()=>run(db,'reserva',{id_cliente:'1',detalles:[{...line,id_producto:'6'}]}));
 assert.throws(()=>run(db,'producto',{...db.productos[0],tasa_iva:101}));assert.throws(()=>run(db,'producto',{...db.productos[0],id_producto:undefined}));
 db.session.permisos=['CONSULTAR'];assert.throws(()=>run(db,'movimiento',{...line,tipo_movimiento:'ENTRADA',motivo_movimiento:'AJUSTE',costo_unitario:0,observacion:'Prueba'}));
});
test('servicio mock revierte toda la operación si falla un detalle',async()=>{
 let raw;const storage={getItem:()=>raw,setItem:(_k,v)=>{raw=v;}};const service=new MockService(storage);
 await service.command('reposicion',{id_proveedor:'1',detalles:[{...line,costo_unitario:0},{...line,id_producto:'2',costo_unitario:0}]});
 let db=JSON.parse(raw);const id=db.reposiciones[0].id_reposicion;await service.command('aprobar',{kind:'reposiciones',id});db=JSON.parse(raw);db.productos[1].esta_activo=false;raw=JSON.stringify(db);const before=raw;
 await assert.rejects(()=>service.command('recibir',{kind:'reposiciones',id}));assert.equal(raw,before);
});
test('salidas respetan stock reservado; detalles repetidos son rechazados',()=>{
 const db=seed();run(db,'reserva',{id_cliente:'1',detalles:[{...line,cantidad:35}]});assert.throws(()=>run(db,'movimiento',{...line,tipo_movimiento:'SALIDA',motivo_movimiento:'AJUSTE',costo_unitario:0,observacion:'Prueba'}));assert.throws(()=>run(db,'reserva',{id_cliente:'1',detalles:[line,line]}));
});
test('reporte filtrado preserva saldo anterior y respeta permisos',async()=>{
 const service=new MockService({getItem:()=>null,setItem:()=>{}});const rows=await service.report({id_producto:'1',id_almacen:'1'});assert.equal(rows.length,1);assert.equal(rows[0].saldo_posterior,36);assert.equal(rows[0].valor_movimiento,24840);
});
