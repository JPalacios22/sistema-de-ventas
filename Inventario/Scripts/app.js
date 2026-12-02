import {createService} from './services.js';
const config=window.INVENTARIO_CONFIG, service=createService(config);
const $=selector=>document.querySelector(selector);
const esc=value=>String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const usd=value=>new Intl.NumberFormat('es-EC',{style:'currency',currency:'USD'}).format(value);
const date=value=>value?new Intl.DateTimeFormat('es-EC',{dateStyle:'short',timeStyle:'short',timeZone:'America/Guayaquil'}).format(new Date(value)):'Sin expiración';
const routes={inicio:['◫','Resumen general'],almacenes:['▤','Almacenes'],productos:['◇','Productos'],stock:['▦','Existencias'],kardex:['≡','Kardex y movimientos'],reposiciones:['↙','Reposiciones'],reservas:['◷','Reservas'],devoluciones:['↶','Devoluciones'],reportes:['▥','Reportes y auditoría']};
/** @type {import('./models').Contexto} */
let db;
let route='inicio', filters={q:'',almacen:'',producto:'',estado:'',desde:'',hasta:''}, editing=null, busy=false;
const can=permission=>db?.session.permisos.includes(permission);
const badge=(text,style='')=>`<span class="badge ${style}">${esc(text)}</span>`;
const stateBadge=state=>badge(state,['PENDIENTE','ACTIVA'].includes(state)?'warning':['RECHAZADA','CANCELADA','EXPIRADA'].includes(state)?'neutral':'');
const product=id=>db.productos.find(p=>p.id_producto===id);
const warehouse=id=>db.almacenes.find(a=>a.id_almacen===id);
const name=(rows,key,id)=>rows.find(r=>r[key]===id)?.nombre || '—';
const options=(rows,key,label,value='',empty='Seleccione…')=>`<option value="">${empty}</option>`+rows.map(r=>`<option value="${esc(r[key])}" ${r[key]===value?'selected':''}>${esc(r[label])}</option>`).join('');
const table=(headers,rows)=>`<div class="table-wrap"><table><thead><tr>${headers.map(h=>`<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.length?rows.map(row=>`<tr>${row.map(c=>`<td>${c}</td>`).join('')}</tr>`).join(''):`<tr><td colspan="${headers.length}" class="empty">No hay registros para los filtros seleccionados.</td></tr>`}</tbody></table></div><div class="table-foot">${rows.length} registros · Información del módulo de inventario</div>`;
const button=(label,attributes='',permission='GESTIONAR',primary=false)=>`<button ${attributes} ${can(permission)?'':'disabled title="Permiso requerido"'} class="${primary?'primary':''}">${label}</button>`;
function heading(title,subtitle,action='') { return `<div class="page-heading"><div><div class="eyebrow">OPERACIONES / INVENTARIO</div><h1>${title}</h1><p class="subtitle">${subtitle}</p></div>${action}</div>`; }
function toolbar({stock=false,status=false,dates=false}={}) {
  return `<div class="toolbar"><label>Buscar<input type="search" id="search" placeholder="Buscar por nombre, código o referencia" value="${esc(filters.q)}"></label>${stock?`<label>Almacén<select id="filter-almacen">${options(db.almacenes,'id_almacen','nombre',filters.almacen,'Todos los almacenes')}</select></label><label>Producto<select id="filter-producto">${options(db.productos,'id_producto','nombre',filters.producto,'Todos los productos')}</select></label>`:''}${status?`<label>Estado<select id="filter-estado">${['','PENDIENTE','APROBADA','RECIBIDA','RECHAZADA','ACTIVA','CONSUMIDA','CANCELADA','EXPIRADA'].map(s=>`<option ${filters.estado===s?'selected':''}>${s || 'Todos'}</option>`).join('')}</select></label>`:''}${dates?`<label>Desde (UTC)<input id="filter-desde" type="date" value="${filters.desde}"></label><label>Hasta (UTC)<input id="filter-hasta" type="date" value="${filters.hasta}"></label>`:''}<button id="clear">Limpiar</button></div>`;
}
const matches=value=>String(value).toLocaleLowerCase().includes(filters.q.toLocaleLowerCase());
function stocks() { return db.stock.filter(s=>(!filters.almacen || s.id_almacen===filters.almacen) && (!filters.producto || s.id_producto===filters.producto) && matches(`${product(s.id_producto)?.nombre} ${product(s.id_producto)?.codigo_sku} ${warehouse(s.id_almacen)?.nombre}`)); }
function stockRows(rows) { return rows.map(s=>[ `<strong>${esc(product(s.id_producto)?.nombre)}</strong><small>${esc(product(s.id_producto)?.codigo_sku)}</small>`,esc(warehouse(s.id_almacen)?.nombre),`<span class="num">${s.stock_fisico}</span>`,s.stock_reservado,`<span class="num">${s.stock_disponible}</span>`,s.stock_disponible<=config.stockCritico?badge('Crítico','danger'):s.stock_disponible<=config.stockBajo?badge('Stock bajo','warning'):badge('Disponible') ]); }
function movementRows(rows) {
  return rows.map(m=>{ const k=db.kardex.find(k=>k.id_kardex===m.id_kardex); const origin=['reposicion','reserva','devolucion','detalle_venta'].find(kind=>m[`id_${kind}`]);
    return [date(m.fecha_movimiento),`<strong>${esc(product(k?.id_producto)?.nombre)}</strong><small>${esc(warehouse(k?.id_almacen)?.nombre)}</small>`,badge(m.tipo_movimiento,m.tipo_movimiento==='SALIDA'?'warning':''),esc(m.motivo_movimiento),m.cantidad,usd(m.costo_unitario),m.saldo_anterior,m.saldo_posterior,origin?`<button class="link-button" data-trace="${origin}" data-id="${esc(m[`id_${origin}`])}">${esc(origin)} #${esc(m[`id_${origin}`])} ↗</button>`:`<small>${esc(m.observacion || 'Manual')} · Usuario ${esc(m.id_usuario)}</small>`];
  });
}
function movements() { return db.movimientos.filter(m=>{const k=db.kardex.find(k=>k.id_kardex===m.id_kardex); return (!filters.almacen || k?.id_almacen===filters.almacen) && (!filters.producto || k?.id_producto===filters.producto) && (!filters.desde || m.fecha_movimiento.slice(0,10)>=filters.desde) && (!filters.hasta || m.fecha_movimiento.slice(0,10)<=filters.hasta) && matches(`${product(k?.id_producto)?.nombre} ${m.motivo_movimiento} ${m.id_movimiento_inventario}`);}); }
function render() {
  $('#nav').innerHTML=Object.entries(routes).map(([key,[icon,title]])=>`<a href="#${key}" class="${route===key?'active':''}" ${route===key?'aria-current="page"':''}><span class="nav-icon">${icon}</span>${title}</a>`).join('');
  $('#mode').textContent=config.mode==='mock'?'DEMOSTRACIÓN LOCAL':'API CONECTADA'; $('#user').textContent=`${db.session.nombre} · ${db.session.rol}`;
  if (!can('CONSULTAR')) { $('#main').innerHTML=heading('Acceso restringido','Su sesión no tiene permiso de consulta de inventario.'); return; }
  let content='';
  if(route==='inicio') {
    const units=db.stock.reduce((s,r)=>s+r.stock_disponible,0), reserved=db.stock.reduce((s,r)=>s+r.stock_reservado,0), low=db.stock.filter(s=>s.stock_disponible<=config.stockBajo), value=db.stock.reduce((s,r)=>s+r.stock_fisico*(product(r.id_producto)?.costo_unitario || 0),0);
    content=heading('Tu inventario, bajo control',`${db.negocio.nombre} · Vista de disponibilidad y operaciones`,button('+ Registrar movimiento','data-new="movimiento"','GESTIONAR',true));
    content+=`<div class="stats">${[['Stock disponible',units,'Unidades listas para entregar','▦'],['Valor de referencia',usd(value),'Stock físico × costo de catálogo','＄'],['Unidades reservadas',reserved,'Reservas activas sin expirar','◷'],['Alertas de stock',low.length,'Pares producto / almacén con stock bajo','!']].map(([label,v,sub,icon])=>`<div class="stat"><div class="stat-label">${label}<span class="stat-icon">${icon}</span></div><strong>${v}</strong><small>${sub}</small></div>`).join('')}</div>`;
    content+=`<div class="two-col"><section class="panel"><div class="panel-head"><div><h2>Necesitan tu atención</h2><p>Disponibilidad por producto y almacén</p></div><a href="#stock">Ver existencias ↗</a></div>${table(['Producto','Almacén','Físico','Reservado','Disponible','Estado'],stockRows(low))}</section><section class="panel"><div class="panel-head"><h2>Actividad reciente</h2>${badge('En este espacio')}</div><div class="activity">${[...db.movimientos].reverse().slice(0,5).map(m=>`<div class="activity-item"><span class="stat-icon">${m.tipo_movimiento==='ENTRADA'?'↙':'↗'}</span><div><p><b>${esc(product(db.kardex.find(k=>k.id_kardex===m.id_kardex)?.id_producto)?.nombre)}</b></p><p>${m.cantidad} unidades · ${esc(m.motivo_movimiento)}</p><small>${date(m.fecha_movimiento)}</small></div></div>`).join('') || '<p>Sin movimientos.</p>'}</div></section></div>`;
    content+=`<div class="notice">${config.mode==='mock'?'Está trabajando con datos ficticios de demostración, guardados en este navegador.':'Los datos provienen del sistema unificado.'} Las alertas usan umbrales visuales: crítico ≤ ${config.stockCritico} y bajo ≤ ${config.stockBajo}. El valor de referencia no sustituye un método contable de valoración.</div>`;
  } else if (route==='almacenes') {
    content=heading('Almacenes','Organiza los espacios donde se encuentra tu inventario.',button('+ Nuevo almacén','data-new="almacen"','GESTIONAR',true))+`<section class="panel">${toolbar()}${table(['Código','Almacén','Dirección','Estado','Acciones'],db.almacenes.filter(a=>matches(`${a.codigo} ${a.nombre}`)).map(a=>[esc(a.codigo),`<strong>${esc(a.nombre)}</strong>`,esc(a.direccion),badge(a.activo?'Activo':'Inactivo',a.activo?'':'neutral'),button('Editar',`data-edit="almacen" data-id="${esc(a.id_almacen)}"`)]))}</section>`;
  } else if (route==='productos') {
    content=heading('Catálogo de productos','Bienes y servicios del catálogo compartido.',button('+ Nuevo producto','data-new="producto"','GESTIONAR',true))+`<section class="panel">${toolbar()}${table(['Producto / SKU','Tipo','Precio','Costo','IVA','Disponible','Estado','Acciones'],db.productos.filter(p=>matches(`${p.nombre} ${p.codigo_sku}`)).map(p=>[`<strong>${esc(p.nombre)}</strong><small>${esc(p.codigo_sku)}</small>`,badge(p.tipo,'neutral'),usd(p.precio_unitario),usd(p.costo_unitario),`${p.tasa_iva}%`,p.tipo==='SERVICIO'?'No aplica':db.stock.filter(s=>s.id_producto===p.id_producto).reduce((v,s)=>v+s.stock_disponible,0),badge(p.esta_activo?'Activo':'Inactivo',p.esta_activo?'':'neutral'),button('Editar',`data-edit="producto" data-id="${esc(p.id_producto)}"`)]))}</section>`;
  } else if (route==='stock') {
    content=heading('Existencias y disponibilidad','Stock físico, reservado y disponible por almacén.')+`<section class="panel">${toolbar({stock:true})}${table(['Producto','Almacén','Físico','Reservado','Disponible','Estado'],stockRows(stocks()))}</section><div class="notice">Disponible = físico − reservado. Los productos sin kardex todavía no tienen existencias registradas. Los servicios no admiten movimientos.</div>`;
  } else if (route==='kardex') {
    content=heading('Kardex y movimientos','Historial cronológico con saldos y referencias de origen.',button('+ Registrar movimiento','data-new="movimiento"','GESTIONAR',true))+`<section class="panel">${toolbar({stock:true,dates:true})}${table(['Fecha','Producto / Almacén','Tipo','Motivo','Cantidad','Costo unit.','Anterior','Posterior','Trazabilidad'],movementRows(movements()))}</section>`;
  } else if (['reposiciones','reservas','devoluciones'].includes(route)) {
    const kind={reposiciones:'reposicion',reservas:'reserva',devoluciones:'devolucion'}[route], key=`id_${kind}`;
    content=heading(routes[route][1],{reposiciones:'Solicita, aprueba y recibe mercadería de proveedores.',reservas:'Separa unidades disponibles para tus clientes.',devoluciones:'Valida el origen y decide el reintegro al almacén.'}[route],button('+ '+{reposicion:'Nueva reposición',reserva:'Nueva reserva',devolucion:'Nueva devolución'}[kind],`data-new="${kind}"`,'GESTIONAR',true));
    const rows=db[route].filter(r=>(!filters.estado || r.estado===filters.estado) && matches(`${r[key]} ${r.observacion || r.motivo || ''} ${r.estado}`)).map(r=>{
      const actions=[];
      const add=(cmd,label,permission='GESTIONAR')=>actions.push(button(label,`data-command="${cmd}" data-kind="${route}" data-id="${esc(r[key])}"`,permission));
      if(route==='reposiciones') {if(r.estado==='PENDIENTE'){add('aprobar','Aprobar','APROBAR');add('rechazar','Rechazar','APROBAR');}if(r.estado==='APROBADA')add('recibir','Recibir','APROBAR');}
      if(route==='reservas' && r.estado==='ACTIVA') {if(r.fecha_expiracion && Date.parse(r.fecha_expiracion)<=Date.now())add('expirar','Marcar expirada');else{add('consumir','Consumir');add('cancelar','Cancelar');}}
      if(route==='devoluciones' && r.estado==='PENDIENTE'){add('aprobar','Aprobar','APROBAR');add('rechazar','Rechazar','APROBAR');}
      return [`<button class="link-button" data-trace="${kind}" data-id="${esc(r[key])}"><b>#${esc(r[key])} ↗</b></button><small>${esc(r.observacion || r.motivo || '')}</small>`,route==='reposiciones'?esc(name(db.proveedores,'id_proveedor',r.id_proveedor)):route==='reservas'?esc(name(db.clientes,'id_cliente',r.id_cliente)):`Venta #${esc(r.id_venta)}`,r.detalles.map(d=>`<strong>${esc(product(d.id_producto)?.nombre)}</strong><small>${d.cantidad} un. · ${esc(warehouse(d.id_almacen)?.nombre)}${route==='devoluciones'?' · '+esc(d.condicion_producto)+(d.reintegrar_stock?' · Reintegrar':' · Sin reintegro'):''}</small>`).join(''),stateBadge(r.estado),date(r.fecha_solicitud || r.fecha_reserva || r.fecha_devolucion)+(route==='reservas'?`<small>Expira: ${date(r.fecha_expiracion)}</small>`:''),`<div class="actions">${actions.join('') || '—'}</div>`];
    });
    content+=`<section class="panel">${toolbar({status:true})}${table(['Referencia',route==='reposiciones'?'Proveedor':route==='reservas'?'Cliente':'Origen','Detalle','Estado','Fecha','Acciones'],rows)}</section>`;
  } else {
    content=heading('Reportes y auditoría','Consulta el Kardex Físico y Valorado y la actividad registrada.');
    content+=`<section class="panel"><div class="panel-head"><div><h2>REP-INV-001 · Kardex Físico y Valorado</h2><p>Catálogo de reportes · Módulo 1 · CSV de movimientos y valor por movimiento</p></div>${button('Generar CSV','id="report"','REPORTAR',true)}</div>${toolbar({stock:true,dates:true})}<div class="notice">Los saldos respetan el historial completo aunque filtre por fechas. El valor por movimiento es cantidad × costo unitario; no se aplica FIFO ni promedio ponderado desde el navegador.</div></section><section class="panel"><div class="panel-head"><h2>Auditoría ${config.mode==='mock'?'de demostración':'del sistema'}</h2></div>${table(['Fecha','Usuario','Acción','Motivo'],[...db.auditoria].reverse().map(a=>[date(a.fecha),esc(a.usuario_aplicacion),esc(a.accion),esc(a.motivo)]))}</section>`;
  }
  $('#main').innerHTML=content; bind();
}
function toast(message) { $('#toast').textContent=message; $('#toast').style.display='block';setTimeout(()=>$('#toast').style.display='none',4000); }
async function load() {
  $('#main').innerHTML='<div class="loading" role="status">Cargando inventario…</div>';
  try{db=await service.snapshot();render();}catch(e){$('#main').innerHTML=`<div class="error-box" role="alert"><h2>No se pudo cargar el inventario</h2><p>${esc(e.message)}</p><button id="retry">Reintentar</button></div>`;$('#retry').onclick=load;}
}
async function perform(command,payload) {
  if(busy)return;busy=true;
  try {await service.command(command,payload);$('#dialog').close();await load();toast('Operación registrada correctamente.');}
  catch(e){if($('#dialog').open)$('#form-error').textContent=e.message;else toast(e.message);}
  finally {busy=false;$('#submit').disabled=false;}
}
function bind() {
  $('#search')?.addEventListener('input',e=>{const start=e.target.selectionStart;filters.q=e.target.value;render();$('#search').focus();$('#search').setSelectionRange(start,start);});
  ['almacen','producto','estado','desde','hasta'].forEach(key=>$('#filter-'+key)?.addEventListener('change',e=>{filters[key]=e.target.value==='Todos'?'':e.target.value;render();}));
  $('#clear')?.addEventListener('click',()=>{filters={q:'',almacen:'',producto:'',estado:'',desde:'',hasta:''};render();});
  document.querySelectorAll('[data-new]').forEach(b=>b.onclick=()=>openForm(b.dataset.new));
  document.querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>openForm(b.dataset.edit,b.dataset.id));
  document.querySelectorAll('[data-command]').forEach(b=>b.onclick=()=>confirmAction(b.dataset));
  document.querySelectorAll('[data-trace]').forEach(b=>b.onclick=()=>trace(b.dataset.trace,b.dataset.id));
  $('#report')?.addEventListener('click',report);
}
function field(label,key,value='',type='text',extra='') { return `<label>${label}<input name="${key}" type="${type}" value="${esc(value)}" ${extra}></label>`; }
function select(label,key,html) {return `<label>${label}<select name="${key}" required>${html}</select></label>`;}
function check(label,key,checked=false){return `<label class="check"><input type="checkbox" name="${key}" ${checked?'checked':''}>${label}</label>`;}
function openForm(kind,id) {
  const rows=kind==='almacen'?db.almacenes:kind==='producto'?db.productos:[],row=rows.find(r=>r[`id_${kind}`]===id) || {};
  editing={kind,id};$('#form').reset();$('#form-error').textContent='';$('#submit').hidden=false;$('#submit').textContent='Guardar';
  $('#dialog-title').textContent=(id?'Editar ':'Registrar ')+kind;
  let fields='';
  if(kind==='almacen') fields=field('Código único','codigo',row.codigo || '','text','required maxlength="30"')+field('Nombre','nombre',row.nombre || '','text','required maxlength="100"')+field('Dirección','direccion',row.direccion || '','text','maxlength="250"')+check('Almacén activo','activo',row.activo ?? true);
  else if(kind==='producto') fields=field('SKU único','codigo_sku',row.codigo_sku || '','text','required maxlength="50"')+field('Nombre','nombre',row.nombre || '','text','required maxlength="150"')+select('Tipo','tipo',['BIEN','SERVICIO'].map(t=>`<option ${row.tipo===t?'selected':''}>${t}</option>`).join(''))+field('Precio unitario','precio_unitario',row.precio_unitario ?? 0,'number','min="0" step="0.01" required')+field('Costo unitario','costo_unitario',row.costo_unitario ?? 0,'number','min="0" step="0.01" required')+field('IVA (%)','tasa_iva',row.tasa_iva ?? 15,'number','min="0" max="100" step="0.01" required')+`<label class="wide">Descripción<textarea name="descripcion">${esc(row.descripcion)}</textarea></label>`+check('Producto activo','esta_activo',row.esta_activo ?? true);
  else {
    if(kind==='movimiento')fields=select('Tipo de movimiento','tipo_movimiento','<option>ENTRADA</option><option>SALIDA</option>')+select('Motivo','motivo_movimiento','<option>AJUSTE</option><option>INVENTARIO_INICIAL</option>');
    if(kind==='reposicion')fields=select('Proveedor','id_proveedor',options(db.proveedores,'id_proveedor','nombre'));
    if(kind==='reserva')fields=select('Cliente','id_cliente',options(db.clientes,'id_cliente','nombre'))+field('Expiración (hora local)','fecha_expiracion','','datetime-local')+`<label>Venta de origen (opcional)<select name="id_venta">${options(db.ventas,'id_venta','referencia')}</select></label>`;
    if(kind==='devolucion')fields=select('Venta de origen','id_venta',options(db.ventas,'id_venta','referencia'))+`<label>Garantía (opcional)<select name="id_garantia">${options(db.garantias,'id_garantia','referencia')}</select></label>`+field('Tipo de devolución','tipo_devolucion','CLIENTE','text','maxlength="20"');
    fields+=`<label class="wide">${kind==='devolucion'?'Motivo':'Observación'}<textarea name="${kind==='devolucion'?'motivo':'observacion'}" maxlength="255" ${['movimiento','devolucion'].includes(kind)?'required':''}></textarea></label>`;
  }
  $('#fields').innerHTML=`<div class="form-grid">${fields}</div>`+(!['almacen','producto'].includes(kind)?`<div class="detail-title"><b>Producto · Almacén · Cantidad${['reposicion','movimiento'].includes(kind)?' · Costo':''}</b>${kind!=='movimiento'?'<button type="button" id="add-line">+ Agregar detalle</button>':''}</div><div id="details"></div>`:'');
  if($('#details')){addLine(kind);$('#add-line')?.addEventListener('click',()=>addLine(kind));}
  $('#dialog').showModal();
}
function addLine(kind) {
  const el=document.createElement('div');el.className='detail-row';
  el.innerHTML=`<select data-key="id_producto" aria-label="Producto" required>${options(db.productos.filter(p=>p.esta_activo && p.tipo==='BIEN'),'id_producto','nombre')}</select><select data-key="id_almacen" aria-label="Almacén" required>${options(db.almacenes.filter(a=>a.activo),'id_almacen','nombre')}</select><input data-key="cantidad" aria-label="Cantidad" type="number" min="1" max="2147483647" step="1" value="1" required>${['reposicion','movimiento'].includes(kind)?'<input data-key="costo_unitario" aria-label="Costo unitario" type="number" min="0" step="0.01" value="0" required>':''}${kind!=='movimiento'?'<button type="button" aria-label="Quitar detalle">×</button>':''}${kind==='devolucion'?'<input class="condition" data-key="condicion_producto" aria-label="Condición del producto" placeholder="Condición del producto" maxlength="30" required><label class="check"><input data-key="reintegrar_stock" type="checkbox"> Reintegrar al stock</label>':''}`;
  el.querySelector('button')?.addEventListener('click',()=>el.remove());
  el.querySelector('[data-key=id_producto]').addEventListener('change',e=>{const cost=el.querySelector('[data-key=costo_unitario]');if(cost)cost.value=product(e.target.value)?.costo_unitario || 0;});
  $('#details').append(el);
}
$('#form').addEventListener('submit',e=>{
  e.preventDefault();if(!editing || busy)return;
  if(editing.command){$('#submit').disabled=true;perform(editing.command,editing.payload);return;}
  const {kind,id}=editing, data=Object.fromEntries(new FormData(e.target));
  for(const k of ['precio_unitario','costo_unitario','tasa_iva']) if(k in data)data[k]=Number(data[k]);
  if(kind==='almacen')data.activo=!!data.activo;
  if(kind==='producto')data.esta_activo=!!data.esta_activo;
  if(id)data[`id_${kind}`]=id;
  for(const key of ['id_venta','id_garantia'])if(key in data && !data[key])data[key]=null;
  if(data.fecha_expiracion!==undefined)data.fecha_expiracion=data.fecha_expiracion?new Date(data.fecha_expiracion).toISOString():null;
  if($('#details'))data.detalles=[...document.querySelectorAll('.detail-row')].map(row=>Object.fromEntries([...row.querySelectorAll('[data-key]')].map(input=>[input.dataset.key,input.type==='checkbox'?input.checked:input.type==='number'?Number(input.value):input.value])));
  const payload=kind==='movimiento'?{...data,...data.detalles[0]}:data;if(kind==='movimiento')delete payload.detalles;
  $('#submit').disabled=true;perform(kind,payload);
});
function confirmAction({command,kind,id}) {
  editing={command,payload:{kind,id}};$('#dialog-title').textContent='Confirmar operación';$('#fields').innerHTML=`<p>¿Desea <b>${esc(command)}</b> el documento <b>#${esc(id)}</b>?</p><p class="subtitle">La operación quedará registrada y actualizará el stock cuando corresponda.</p>`;$('#form-error').textContent='';$('#submit').hidden=false;$('#submit').textContent='Confirmar';$('#dialog').showModal();
}
async function trace(kind,id) {
  editing=null;$('#dialog-title').textContent=`Trazabilidad · ${kind} #${id}`;$('#fields').innerHTML='<p>Cargando referencias…</p>';$('#form-error').textContent='';$('#submit').hidden=true;$('#dialog').showModal();
  try{const data=await service.trace(kind,id);$('#fields').innerHTML=`<p class="subtitle">Origen, venta, factura, garantía e impacto contable proporcionados por los módulos compartidos.</p><pre class="trace">${esc(JSON.stringify(data,null,2))}</pre>`;}catch(e){$('#form-error').textContent=e.message;}
}
async function report() {
  if(filters.desde && filters.hasta && filters.desde>filters.hasta){toast('La fecha inicial no puede superar la final.');return;}
  const btn=$('#report');btn.disabled=true;
  try{
    const rows=await service.report({id_producto:filters.producto || null,id_almacen:filters.almacen || null,desde:filters.desde || null,hasta:filters.hasta || null});
    if(!rows.length){toast('No hay movimientos en el rango seleccionado.');return;}
    const keys=Object.keys(rows[0]),cell=v=>'"'+String(v ?? '').replace(/^[=+@-]/,"'$&").replaceAll('"','""')+'"';
    const csv='\ufeff'+[keys,...rows.map(r=>keys.map(k=>r[k]))].map(r=>r.map(cell).join(';')).join('\r\n');
    const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download='REP-INV-001.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('Reporte generado.');
  }catch(e){toast(e.message);}finally{btn.disabled=false;}
}
$('#close').onclick=$('#cancel').onclick=()=>$('#dialog').close();
window.addEventListener('hashchange',()=>{route=location.hash.slice(1) in routes?location.hash.slice(1):'inicio';filters={q:'',almacen:'',producto:'',estado:'',desde:'',hasta:''};load();});
window.addEventListener('storage',e=>{if(e.key==='nexo.inventario.demo.v1')load();});
route=location.hash.slice(1) in routes?location.hash.slice(1):'inicio';load();
setInterval(async()=>{if(!$('#dialog').open && !busy && db){try{db=await service.snapshot();render();}catch{/* Una actualización manual mostrará el error completo. */}}},60000);
