import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ApiService} from '../Scripts/services.js';
test('adaptador API transporta sesión, CSRF, auditoría y cuerpos tipados',async()=>{
 const original=globalThis.fetch,calls=[];
 globalThis.fetch=async(url,init)=>{calls.push({url,init});return new Response(JSON.stringify(url.endsWith('contexto')?{csrf_token:'test-token'}:{ok:true}),{status:200});};
 try{
  const api=new ApiService('/api/');await api.snapshot();await api.command('producto',{id_producto:'9007199254740993',codigo_sku:'SKU',nombre:'Prueba'});
  assert.equal(calls[1].url,'/api/inventario/productos/9007199254740993');assert.equal(calls[1].init.method,'PUT');assert.equal(calls[1].init.credentials,'include');assert.equal(calls[1].init.headers['X-CSRF-Token'],'test-token');assert.ok(calls[1].init.headers['X-Idempotency-Key']);
  await api.command('recibir',{kind:'reposiciones',id:'9',observacion:'Recepción aprobada'});assert.equal(calls[2].url,'/api/inventario/reposiciones/9/recibir');assert.equal(decodeURIComponent(calls[2].init.headers['X-Audit-Reason']),'Recepción aprobada');
  await api.report({desde:'2026-12-01',hasta:'2026-12-02'});assert.equal(JSON.parse(calls[3].init.body).id_modulo,'1');
 }finally{globalThis.fetch=original;}
});
test('API maneja RESTRICT/CHECK y respuesta sin contenido',async()=>{
 const original=globalThis.fetch;const api=new ApiService('/api');
 try{
  globalThis.fetch=async()=>new Response(JSON.stringify({detail:'El almacén tiene referencias y no se puede eliminar.'}),{status:409});await assert.rejects(()=>api.snapshot(),/tiene referencias/);
  globalThis.fetch=async()=>new Response('{}',{status:422});await assert.rejects(()=>api.snapshot(),/CHECK/);
  globalThis.fetch=async()=>new Response(null,{status:204});assert.equal(await api.command('almacen',{codigo:'A',nombre:'A'}),null);
 }finally{globalThis.fetch=original;}
});
