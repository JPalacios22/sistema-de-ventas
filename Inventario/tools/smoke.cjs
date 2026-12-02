const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
(async()=>{
 const browser=await chromium.launch({headless:true,channel:'msedge'});
 const page=await browser.newPage({viewport:{width:1440,height:1000}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:5173');await page.getByRole('heading',{name:'Tu inventario, bajo control'}).waitFor();
 await page.screenshot({path:path.resolve('tools/preview-desktop.png'),fullPage:true});
 await page.locator('nav a[href="#reservas"]').click();await page.getByRole('button',{name:'+ Nueva reserva'}).click();
 await page.locator('[name=id_cliente]').selectOption('1');await page.locator('[data-key=id_producto]').selectOption('1');await page.locator('[data-key=id_almacen]').selectOption('1');await page.locator('[data-key=cantidad]').fill('2');await page.getByRole('button',{name:'Guardar',exact:true}).click();await page.getByRole('button',{name:'Consumir',exact:true}).waitFor();
 await page.getByRole('button',{name:'Consumir',exact:true}).click();await page.getByRole('button',{name:'Confirmar',exact:true}).click();await page.locator('tbody').getByText('CONSUMIDA',{exact:true}).waitFor();
 await page.locator('nav a[href="#stock"]').click();assert.match(await page.locator('tbody tr').first().innerText(),/34/);
 await page.locator('nav a[href="#reposiciones"]').click();await page.getByRole('button',{name:'+ Nueva reposición'}).click();await page.locator('[name=id_proveedor]').selectOption('1');await page.locator('[data-key=id_producto]').selectOption('1');await page.locator('[data-key=id_almacen]').selectOption('1');await page.locator('[data-key=cantidad]').fill('5');await page.getByRole('button',{name:'Guardar',exact:true}).click();await page.getByRole('button',{name:'Aprobar',exact:true}).click();await page.getByRole('button',{name:'Confirmar',exact:true}).click();await page.getByRole('button',{name:'Recibir',exact:true}).click();await page.getByRole('button',{name:'Confirmar',exact:true}).click();await page.locator('tbody').getByText('RECIBIDA',{exact:true}).waitFor();
 await page.locator('nav a[href="#devoluciones"]').click();await page.getByRole('button',{name:'+ Nueva devolución'}).click();await page.locator('[name=id_venta]').selectOption('1');await page.locator('[name=motivo]').fill('Producto sin uso');await page.locator('[data-key=id_producto]').selectOption('1');await page.locator('[data-key=id_almacen]').selectOption('1');await page.locator('[data-key=cantidad]').fill('1');await page.locator('[data-key=condicion_producto]').fill('NUEVO');await page.locator('[data-key=reintegrar_stock]').check();await page.getByRole('button',{name:'Guardar',exact:true}).click();await page.getByRole('button',{name:'Aprobar',exact:true}).click();await page.getByRole('button',{name:'Confirmar',exact:true}).click();await page.locator('tbody').getByText('APROBADA',{exact:true}).waitFor();
 await page.locator('nav a[href="#almacenes"]').click();await page.getByRole('button',{name:'+ Nuevo almacén'}).click();await page.locator('[name=codigo]').fill('TEST-01');await page.locator('[name=nombre]').fill('Almacén de verificación');await page.getByRole('button',{name:'Guardar',exact:true}).click();await page.getByText('Almacén de verificación',{exact:true}).waitFor();
 await page.locator('nav a[href="#productos"]').click();await page.getByRole('button',{name:'+ Nuevo producto'}).click();await page.locator('[name=codigo_sku]').fill('TEST-SKU');await page.locator('[name=nombre]').fill('Producto de verificación');await page.getByRole('button',{name:'Guardar',exact:true}).click();await page.getByText('Producto de verificación',{exact:true}).waitFor();
 await page.locator('nav a[href="#kardex"]').click();await page.locator('[data-trace]').first().click();await page.locator('.trace').waitFor();await page.getByRole('button',{name:'Cerrar',exact:true}).click();
 await page.locator('nav a[href="#reportes"]').click();const downloaded=page.waitForEvent('download');await page.getByRole('button',{name:'Generar CSV'}).click();assert.equal((await downloaded).suggestedFilename(),'REP-INV-001.csv');
 await page.reload();await page.getByRole('heading',{name:'Reportes y auditoría'}).waitFor();
 await page.setViewportSize({width:390,height:844});await page.locator('nav a[href="#inicio"]').click();await page.getByRole('heading',{name:'Tu inventario, bajo control'}).waitFor();await page.screenshot({path:path.resolve('tools/preview-mobile.png'),fullPage:true});
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'Desbordamiento horizontal de página');assert.deepEqual(errors,[]);
 console.log('UI OK: reservas/consumo, reposición/recepción, devolución/reintegro, altas, trazabilidad, CSV, persistencia y móvil; sin errores JavaScript.');
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1);});



