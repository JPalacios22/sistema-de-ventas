import {seed} from './seed.js';
import {clone, execute, stock, ledger} from './domain.js';
const storageKey = 'nexo.inventario.demo.v1';
export class MockService {
  constructor(storage = localStorage) { this.storage=storage; }
  read() { const raw=this.storage.getItem(storageKey); return raw ? JSON.parse(raw) : seed(); }
  /** @returns {Promise<import('./models').Contexto>} */
  async snapshot() { const db=this.read(); return {...db,stock:stock(db),movimientos:ledger(db)}; }
  async command(command,payload) {
    const run = () => { const db=clone(this.read()); execute(db,command,payload,db.session); this.storage.setItem(storageKey,JSON.stringify(db)); };
    if (globalThis.navigator?.locks) await navigator.locks.request(storageKey,run); else run();
  }
  async report(filters) {
    const db=this.read(); if(!db.session.permisos.includes('REPORTAR')) throw new Error('No tiene permiso para reportes.');
    if(!db.reportes_catalogo.some(r=>r.codigo_reporte==='REP-INV-001' && r.id_modulo==='1' && r.activo)) throw new Error('El reporte no está disponible en el catálogo.');
    return ledger(db).filter(m=>{
      const k=db.kardex.find(k=>k.id_kardex===m.id_kardex);
      return (!filters.id_producto || k.id_producto===filters.id_producto) && (!filters.id_almacen || k.id_almacen===filters.id_almacen) && (!filters.desde || m.fecha_movimiento.slice(0,10)>=filters.desde) && (!filters.hasta || m.fecha_movimiento.slice(0,10)<=filters.hasta);
    }).map(m=>({...m,valor_movimiento:(m.tipo_movimiento==='ENTRADA'?1:-1)*m.cantidad*m.costo_unitario}));
  }
  async trace(kind,id) {
    const db=this.read();
    const sale=kind==='venta'?id:kind==='detalle_venta'?db.detalles_venta.find(d=>d.id_detalle_venta===id)?.id_venta:kind==='garantia'?db.garantias.find(g=>g.id_garantia===id)?.id_venta:kind==='devolucion'?db.devoluciones.find(d=>d.id_devolucion===id)?.id_venta:kind==='reserva'?db.reservas.find(r=>r.id_reserva===id)?.id_venta:null;
    const document=db[{reposicion:'reposiciones',reserva:'reservas',devolucion:'devoluciones'}[kind]]?.find(r=>r[`id_${kind}`]===id);
    return {origen:kind,id,documento:document || null,venta:db.ventas.find(v=>v.id_venta===sale) || null,facturas:db.facturas.filter(f=>f.id_venta===sale),garantias:db.garantias.filter(g=>g.id_venta===sale),operaciones_contables:db.operaciones_contables.filter(o=>o.id_venta===sale)};
  }
}
export class ApiService {
  constructor(base) { this.base=base.replace(/\/$/,''); }
  async request(path,options={}) {
    const controller=new AbortController(), timeout=setTimeout(()=>controller.abort(),20000);
    try {
      const response=await fetch(this.base+path,{...options,credentials:'include',signal:controller.signal,headers:{Accept:'application/json',...(options.body?{'Content-Type':'application/json','X-Idempotency-Key':crypto.randomUUID(),'X-Audit-Reason':encodeURIComponent(JSON.parse(options.body).observacion || JSON.parse(options.body).motivo || 'Operación de inventario'),'X-CSRF-Token':this.csrf || ''}:{}),...options.headers}});
      if (!response.ok) {
        const problem=await response.json().catch(()=>({}));
        const errors={401:'La sesión expiró. Inicie sesión en el sistema unificado.',403:'No tiene permiso para esta acción.',409:'Conflicto: código duplicado, stock modificado o transición ya procesada.',422:'Datos inválidos o restricción CHECK. Revise los campos.'};
        throw new Error(problem.detail || errors[response.status] || `Error del servicio (${response.status}).`);
      }
      return response.status===204 ? null : await response.json();
    } catch(error) { if(error.name==='AbortError') throw new Error('El servidor tardó demasiado. Actualice los datos antes de reintentar una operación.'); throw error; }
    finally { clearTimeout(timeout); }
  }
  /** @returns {Promise<import('./models').Contexto>} */
  async snapshot() {
    const result=await this.request('/inventario/contexto');
    this.csrf=result.csrf_token;
    return result;
  }
  command(command,payload) {
    const resources={producto:'productos',almacen:'almacenes',movimiento:'movimientos',reposicion:'reposiciones',reserva:'reservas',devolucion:'devoluciones'};
    if (resources[command]) {
      const id=payload[`id_${command}`];
      return this.request(`/inventario/${resources[command]}${id?'/'+encodeURIComponent(id):''}`,{method:id?'PUT':'POST',body:JSON.stringify(payload)});
    }
    return this.request(`/inventario/${payload.kind}/${encodeURIComponent(payload.id)}/${command}`,{method:'POST',body:JSON.stringify({observacion:payload.observacion || command})});
  }
  report(filters) { return this.request('/reportes/REP-INV-001/ejecuciones',{method:'POST',body:JSON.stringify({id_modulo:'1',filtros:filters})}); }
  trace(kind,id) { return this.request(`/inventario/trazabilidad/${encodeURIComponent(kind)}/${encodeURIComponent(id)}`); }
}
export function createService(config) { if(!['mock','api'].includes(config.mode)) throw new Error('Modo de configuración inválido.'); return config.mode==='api'?new ApiService(config.apiBase):new MockService(); }
