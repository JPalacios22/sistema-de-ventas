(() => {
    'use strict';

    const api = 'Api/RecursosHumanos.ashx';
    const $ = (selector, root = document) => root.querySelector(selector);
    const state = { page: 'inicio', summary: null, employees: [], catalogs: { cargos: [], departamentos: [], horarios: [] }, attendance: [], requests: [], payroll: [], organization: { departamentos: [], cargos: [] }, search: '', filter: 'todos' };
    const avatarColors = ['','violet','blue','warm','pink'];
    const pageNames = { inicio: 'Panel general', empleados: 'Colaboradores', asistencia: 'Asistencia', ausencias: 'Vacaciones y permisos', nomina: 'Nómina', organizacion: 'Organización' };
    const icons = {
        plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
        people: '<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="4"/><path d="M2 21v-2a7 7 0 0 1 14 0v2m.5-17a4 4 0 0 1 0 8M19 15a6 6 0 0 1 3 5"/></svg>',
        team: '<svg viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="6" rx="2"/><rect x="3" y="15" width="8" height="6" rx="2"/><rect x="13" y="15" width="8" height="6" rx="2"/><path d="M12 10v3m-5 0h10"/></svg>',
        calendar: '<svg viewBox="0 0 24 24"><path d="M4 5h16M7 3v4m10-4v4M5 9h14v11H5z"/><path d="M9 14h6"/></svg>',
        search: '<svg viewBox="0 0 24 24"><circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 4 4"/></svg>',
        edit: '<svg viewBox="0 0 24 24"><path d="m14 5 5 5m-12 9-3 1 1-4L16.5 3.5a2.12 2.12 0 0 1 3 3L8 18z"/></svg>',
        eye: '<svg viewBox="0 0 24 24"><path d="M2.5 12s3.3-6 9.5-6 9.5 6 9.5 6-3.3 6-9.5 6-9.5-6-9.5-6Z"/><circle cx="12" cy="12" r="2.5"/></svg>',
        export: '<svg viewBox="0 0 24 24"><path d="M12 3v12m-5-5 5 5 5-5M5 17v4h14v-4"/></svg>',
        download: '<svg viewBox="0 0 24 24"><path d="M12 3v12m-5-5 5 5 5-5M5 17v4h14v-4"/></svg>',
        clock: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
        pay: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="M3 10h18m-13 5h3"/></svg>'
    };
    const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[char]);
    const normalized = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

    function parseDate(value) {
        if (!value) return null;
        if (value instanceof Date) return value;
        if (typeof value === 'string') {
            const mysqlDate = /^\/(?:Date)\((-?\d+)\)\/$/.exec(value);
            if (mysqlDate) return new Date(Number(mysqlDate[1]));
            const dateOnly = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
            if (dateOnly) return new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]));
        }
        const date = new Date(value);
        return Number.isNaN(date.getTime()) ? null : date;
    }

    function dateFormat(value, options = {}) {
        const date = parseDate(value);
        return date ? new Intl.DateTimeFormat('es-EC', options).format(date) : '—';
    }

    function getInitials(first, last) {
        return `${String(first ?? '').trim().charAt(0)}${String(last ?? '').trim().charAt(0)}`.toUpperCase() || '·';
    }

    function fullName(person) { return `${person.nombres ?? ''} ${person.apellidos ?? ''}`.trim(); }

    function statusMarkup(value) {
        const clean = String(value ?? '').trim();
        const key = normalized(clean).replace(/[\s_]+/g, '-');
        const className = key.includes('pend') || key.includes('solicit') ? 'status-pendiente' : key.includes('rechaz') ? 'status-rechazada' : key.includes('vacac') ? 'status-vacaciones' : key.includes('ausen') || key.includes('falta') ? 'status-ausente' : key.includes('inactiv') ? 'status-inactivo' : key.includes('pagad') ? 'status-pagada' : key.includes('aprob') || key.includes('activo') || key.includes('presente') || key.includes('complet') ? 'status-active' : 'status-inactivo';
        return `<span class="status-pill ${className}">${escapeHtml(clean || 'Sin registrar')}</span>`;
    }

    function initialsAvatar(person, extra = '') {
        const index = Math.abs(Number(person.id ?? 0)) % avatarColors.length;
        return `<span class="person-avatar ${avatarColors[index]} ${extra}">${escapeHtml(getInitials(person.nombres, person.apellidos))}</span>`;
    }

    async function getData(action) {
        const response = await fetch(`${api}?accion=${encodeURIComponent(action)}`, { headers: { Accept: 'application/json' }, cache: 'no-store' });
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error || 'No se pudo consultar la base de datos.');
        return payload;
    }

    async function postData(action, payload) {
        const response = await fetch(`${api}?accion=${encodeURIComponent(action)}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(payload), cache: 'no-store' });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'No se pudo completar la solicitud.');
        return result;
    }

    let noticeTimer;
    function notify(message, type = '') {
        const notice = $('#notification');
        notice.textContent = message;
        notice.className = `notification show${type ? ` ${type}` : ''}`;
        clearTimeout(noticeTimer);
        noticeTimer = setTimeout(() => { notice.className = 'notification'; }, 4200);
    }

    function setConnection(online) {
        const indicator = $('#connection-status');
        indicator.classList.toggle('is-offline', !online);
        $('#connection-text').textContent = online ? 'MySQL conectado' : 'Conexión pendiente';
    }

    function showLoading() {
        $('#page-content').innerHTML = '<div class="loading"><span class="spinner"></span>Conectando con el sistema de talento humano…</div>';
    }

    function greeting() {
        const hour = new Date().getHours();
        return hour < 12 ? 'Buenos días' : hour < 18 ? 'Buenas tardes' : 'Buenas noches';
    }

    function metricCard(label, value, detail, icon, color) {
        return `<article class="metric-card"><div class="metric-copy"><div class="metric-label">${escapeHtml(label)}</div><div class="metric-value">${escapeHtml(value)}</div><div class="metric-note">${detail}</div></div><span class="metric-icon ${color}">${icon}</span></article>`;
    }

    function monthlyNewHires() {
        const now = new Date();
        const data = [];
        for (let offset = 5; offset >= 0; offset--) {
            const date = new Date(now.getFullYear(), now.getMonth() - offset, 1);
            const count = state.employees.filter(person => {
                const hireDate = parseDate(person.fechaIngreso);
                return hireDate && hireDate.getFullYear() === date.getFullYear() && hireDate.getMonth() === date.getMonth();
            }).length;
            data.push({ label: new Intl.DateTimeFormat('es-EC', { month: 'short' }).format(date).replace('.', ''), count });
        }
        return data;
    }

    function chartMarkup() {
        const data = monthlyNewHires();
        const max = Math.max(1, ...data.map(item => item.count));
        const points = data.map((item, i) => ({ ...item, x: 10 + i * 56, y: 90 - (item.count / max) * 70 }));
        const line = points.map(point => `${point.x},${point.y}`).join(' ');
        const area = `10,100 ${line} ${points.at(-1)?.x ?? 290},100`;
        const svg = `<svg class="chart-svg" viewBox="0 0 300 105" preserveAspectRatio="none" role="img" aria-label="Ingresos mensuales de colaboradores registrados en la base"><defs><linearGradient id="areaFade" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stop-color="#65bd91" stop-opacity=".23"/><stop offset="100%" stop-color="#65bd91" stop-opacity="0"/></linearGradient></defs><polygon class="chart-fill" points="${area}"/><polyline class="chart-line" points="${line}"/>${points.map(p => `<circle class="chart-point" cx="${p.x}" cy="${p.y}" r="3"/>`).join('')}</svg>`;
        return `<div class="chart-topline"><span class="chart-figure">${data.reduce((total, item) => total + item.count, 0)}</span><span class="chart-period">nuevos ingresos · 6 meses</span></div><div class="chart-legend"><span><span class="legend-dot"></span>Ingresos registrados</span></div><div class="chart-wrap">${svg}</div><div class="chart-axis">${data.map(item => `<span>${escapeHtml(item.label)}</span>`).join('')}</div><div class="chart-caption"><span>Ingresos registrados en la base de datos</span><strong>Ver equipo →</strong></div>`;
    }

    function recentPeopleMarkup() {
        const people = state.summary?.ingresosRecientes ?? [];
        if (!people.length) return '<div class="empty-note">Aún no hay colaboradores registrados.</div>';
        return people.slice(0, 5).map(person => `<div class="person-row" role="button" tabindex="0" data-person="${Number(person.id)}">${initialsAvatar(person)}<span class="person-info"><strong>${escapeHtml(fullName(person))}</strong><small>${escapeHtml(person.cargo ?? 'Sin cargo')} · ${escapeHtml(person.departamento ?? 'Sin área')}</small></span><span class="person-date">${dateFormat(person.fechaIngreso, { day: 'numeric', month: 'short' })}</span></div>`).join('');
    }

    function departmentMarkup() {
        const departments = (state.organization?.departamentos ?? []).filter(department => Number(department.colaboradores) > 0).slice(0, 4);
        const colors = ['', 'second', 'third', 'fourth'];
        if (!departments.length) return '<div class="empty-note">Los departamentos aparecerán al conectar la base de datos.</div>';
        const total = Math.max(1, Number(state.summary?.totalColaboradores ?? 0));
        const palette = ['#378d70', '#77bc94', '#c8dfcc', '#e9eedf'];
        const sum = departments.reduce((count, department) => count + Number(department.colaboradores), 0) || 1;
        let edge = 0;
        const segments = departments.map((department, index) => {
            const start = edge;
            edge += Number(department.colaboradores) / sum * 100;
            return `${palette[index % palette.length]} ${start.toFixed(2)}% ${edge.toFixed(2)}%`;
        });
        const ring = segments.length ? `conic-gradient(${segments.join(',')})` : '#e9eedf';
        return `<div class="workforce-content"><div class="donut" style="background:${ring}" role="img" aria-label="Distribución del equipo por departamento"><span class="donut-label">${escapeHtml(total)}<small>personas</small></span></div><div class="legend-list">${departments.map((department, index) => `<div class="legend-item"><span class="legend-swatch ${colors[index] ?? 'fourth'}"></span><span>${escapeHtml(department.nombre)}</span><span class="legend-count">${escapeHtml(department.colaboradores)}</span></div>`).join('')}</div></div>`;
    }

    function homePage() {
        const summary = state.summary ?? {};
        const newHires = (summary.ingresosRecientes ?? []).slice(0, 3);
        return `<section class="page-heading"><div><span class="eyebrow">GESTIÓN DE PERSONAS</span><h1>Tu equipo, en un mismo lugar.</h1><p>Una mirada clara a todo lo que hace crecer a nuestra organización.</p></div><div class="heading-actions"><button class="button button-soft" data-action="export" data-export="empleados">${icons.download}<span>Exportar</span></button></div></section>
            <section class="welcome-banner"><div class="welcome-copy"><span class="eyebrow">${escapeHtml(dateFormat(new Date(), { weekday: 'long', day: 'numeric', month: 'long' }).toUpperCase())}</span><h2>${greeting()}, equipo de <span>talento</span> <span aria-hidden="true">✳</span></h2><p>Las personas correctas. En el lugar correcto. En el momento correcto.</p></div><div class="banner-actions"><button class="button banner-secondary" data-navigate="empleados">Ver equipo</button><button class="button banner-primary" data-action="new-employee">${icons.plus} Nuevo colaborador</button></div><span class="banner-decoration"></span></section>
            <section class="metric-grid" aria-label="Indicadores del equipo">${metricCard('Personas en el equipo', summary.totalColaboradores ?? '—', `<span class="positive">● ${escapeHtml(summary.activos ?? '—')} activas</span>`, icons.people, 'icon-green')}${metricCard('Ingresos recientes', newHires.length, 'En los últimos registros', '<span aria-hidden="true">✳</span>', 'icon-violet')}${metricCard('Áreas del equipo', summary.totalDepartamentos ?? '—', 'Con personas asignadas', icons.team, 'icon-amber')}${metricCard('Solicitudes pendientes', summary.pendientes ?? '—', 'Vacaciones y permisos', icons.calendar, 'icon-blue')}</section>
            <section class="data-grid"><article class="panel"><div class="panel-header"><div><h2 class="panel-title">Personas que se unieron al equipo</h2><div class="panel-subtitle">Ingresos más recientes</div></div><button class="text-link" data-navigate="empleados">Ver todos →</button></div><div class="people-list">${recentPeopleMarkup()}</div></article><article class="panel"><div class="panel-header"><div><h2 class="panel-title">Crecimiento del equipo</h2><div class="panel-subtitle">Nuevos ingresos por mes</div></div>${icons.team}</div><div class="activity-chart">${chartMarkup()}</div></article></section>
            <section class="bottom-grid"><article class="panel workforce-panel"><div class="panel-header"><div><h2 class="panel-title">Nuestra organización</h2><div class="panel-subtitle">Personas por departamento</div></div><button class="text-link" data-navigate="organizacion">Ver estructura →</button></div>${departmentMarkup()}</article><article class="panel"><div class="panel-header"><div><h2 class="panel-title">Altas recientes</h2><div class="panel-subtitle">Últimas incorporaciones</div></div><span class="birthday-icon">✦</span></div><div class="birthday-list">${newHires.length ? newHires.slice(0, 3).map(person => `<div class="birthday-row">${initialsAvatar(person)}<span class="birthday-info"><strong>${escapeHtml(fullName(person))}</strong><small>${escapeHtml(person.cargo ?? 'Nuevo colaborador')}</small></span><span class="birthday-day">${dateFormat(person.fechaIngreso, { day: 'numeric', month: 'short' })}</span></div>`).join('') : '<div class="empty-note">Las nuevas incorporaciones aparecerán aquí.</div>'}</div></article></section>`;
    }

    function tablePageHeading(eyebrow, title, subtitle, buttonText = '', buttonAction = '', secondary = '') {
        const button = buttonText ? `<div class="heading-actions">${secondary ? `<button class="button button-soft" data-action="export" data-export="${escapeHtml(secondary)}">${icons.export} Exportar</button>` : ''}<button class="button button-primary" data-action="${escapeHtml(buttonAction)}">${icons.plus} ${escapeHtml(buttonText)}</button></div>` : '';
        return `<section class="page-heading"><div><span class="eyebrow">${escapeHtml(eyebrow)}</span><h1>${escapeHtml(title)}</h1><p>${escapeHtml(subtitle)}</p></div>${button}</section>`;
    }

    function searchableRows(search, filters, emptyMessage) {
        return `<tr><td colspan="7"><div class="empty-state"><strong>${escapeHtml(search || state.filter !== 'todos' ? 'No hay resultados para esta búsqueda' : emptyMessage)}</strong>${escapeHtml(search || state.filter !== 'todos' ? 'Prueba otro nombre, estado o término de búsqueda.' : 'Los datos se mostrarán aquí al conectar con MySQL.')}</div></td></tr>`;
    }

    function employeePage() {
        const search = state.search.trim();
        const rows = state.employees.filter(person => {
            const text = normalized([fullName(person), person.cedula, person.correo, person.cargo, person.departamento].join(' '));
            const status = normalized(person.estado);
            return (!search || text.includes(normalized(search))) && (state.filter === 'todos' || (state.filter === 'activo' && ['activo','activa','active'].includes(status)) || (state.filter === 'inactivo' && status.includes('inactiv')));
        });
        return `${tablePageHeading('EQUIPO Y DESARROLLO', 'Personas con propósito.', `${state.employees.length} colaborador${state.employees.length === 1 ? '' : 'es'} registrado${state.employees.length === 1 ? '' : 's'} en el equipo.`, 'Agregar colaborador', 'new-employee', 'empleados')}<section class="panel table-panel"><div class="panel-header table-header-wrap"><div><h2 class="panel-title">Directorio de colaboradores</h2><div class="panel-subtitle">Consulta la información de tu equipo en un solo lugar.</div></div><div class="table-tools"><label class="search-box">${icons.search}<input id="employee-search" type="search" aria-label="Buscar colaborador" placeholder="Buscar persona..." value="${escapeHtml(search)}" /></label><label class="visually-hidden" for="employee-filter">Filtrar por estado</label><select id="employee-filter" class="select-small"><option value="todos" ${state.filter === 'todos' ? 'selected' : ''}>Todos</option><option value="activo" ${state.filter === 'activo' ? 'selected' : ''}>Activos</option><option value="inactivo" ${state.filter === 'inactivo' ? 'selected' : ''}>Inactivos</option></select></div></div><div class="table-scroll"><table><thead><tr><th>COLABORADOR</th><th>CARGO</th><th>DEPARTAMENTO</th><th>FECHA DE INGRESO</th><th>ESTADO</th><th></th></tr></thead><tbody>${rows.length ? rows.map(person => `<tr><td><span class="table-person">${initialsAvatar(person)}<span><strong>${escapeHtml(fullName(person))}</strong><span class="sub-cell">${escapeHtml(person.correo)}</span></span></span></td><td>${escapeHtml(person.cargo ?? '—')}</td><td>${escapeHtml(person.departamento ?? '—')}</td><td>${dateFormat(person.fechaIngreso, { day: 'numeric', month: 'short', year: 'numeric' })}</td><td>${statusMarkup(person.estado)}</td><td><span class="row-actions"><button type="button" class="row-icon" data-action="view-employee" data-id="${Number(person.id)}" aria-label="Ver perfil de ${escapeHtml(fullName(person))}">${icons.eye}</button><button type="button" class="row-icon" data-action="edit-employee" data-id="${Number(person.id)}" aria-label="Editar ${escapeHtml(fullName(person))}">${icons.edit}</button></span></td></tr>`).join('') : searchableRows(search, state.filter, 'Aún no hay colaboradores registrados.')}</tbody></table></div><div class="pagination"><span>Mostrando ${rows.length ? `1–${rows.length} de ${rows.length}` : '0 resultados'}</span><span class="pagination-buttons"><button aria-label="Página anterior" disabled>‹</button><button class="active" aria-label="Página 1">1</button><button aria-label="Página siguiente" disabled>›</button></span></div></section>`;
    }

    function recordsEmpty(message) { return `<tr><td colspan="7"><div class="empty-state"><strong>${escapeHtml(message)}</strong>Los registros aparecerán aquí cuando estén disponibles.</div></td></tr>`; }

    function attendancePage() {
        const rows = state.attendance ?? [];
        return `${tablePageHeading('PRESENCIA Y PUNTUALIDAD', 'Un equipo que está presente.', `${rows.length} marcaciones recientes de asistencia.`)}<section class="panel table-panel"><div class="panel-header"><div><h2 class="panel-title">Registro de asistencia</h2><div class="panel-subtitle">Entradas y salidas registradas para el equipo.</div></div><span class="metric-icon icon-blue">${icons.clock}</span></div><div class="table-scroll"><table><thead><tr><th>COLABORADOR</th><th>CARGO</th><th>FECHA</th><th>HORA DE ENTRADA</th><th>HORA DE SALIDA</th><th>ESTADO</th></tr></thead><tbody>${rows.length ? rows.map(row => `<tr><td><span class="table-person">${initialsAvatar(row)}<span><strong>${escapeHtml(fullName(row))}</strong></span></span></td><td>${escapeHtml(row.cargo)}</td><td>${dateFormat(row.fecha, { day: 'numeric', month: 'short', year: 'numeric' })}</td><td>${escapeHtml(row.entrada ?? '—')}</td><td>${escapeHtml(row.salida ?? 'Pendiente')}</td><td>${statusMarkup(row.estado)}</td></tr>`).join('') : recordsEmpty('Todavía no hay marcaciones de asistencia.')}</tbody></table></div></section>`;
    }

    function requestsPage() {
        const rows = state.requests ?? [];
        const pending = rows.filter(row => normalized(row.estado).includes('pend')).length;
        return `${tablePageHeading('BIENESTAR Y DESCANSO', 'Cuidar al equipo también cuenta.', `${rows.length} solicitudes de vacaciones y permisos en el historial.`)}<section class="panel table-panel"><div class="panel-header"><div><h2 class="panel-title">Solicitudes de vacaciones y permisos</h2><div class="panel-subtitle">${pending ? `${pending} solicitudes pendientes de revisión.` : 'Estado actualizado directamente desde el sistema.'}</div></div><span class="metric-icon icon-amber">${icons.calendar}</span></div><div class="table-scroll"><table><thead><tr><th>COLABORADOR</th><th>TIPO</th><th>DESDE</th><th>HASTA</th><th>DETALLE</th><th>ESTADO</th></tr></thead><tbody>${rows.length ? rows.map(row => `<tr><td>${escapeHtml(row.empleado)}</td><td>${escapeHtml(row.tipo)}</td><td>${dateFormat(row.fechaInicio, { day: 'numeric', month: 'short', year: 'numeric' })}</td><td>${dateFormat(row.fechaFin, { day: 'numeric', month: 'short', year: 'numeric' })}</td><td>${escapeHtml(row.detalle)}</td><td>${statusMarkup(row.estado)}</td></tr>`).join('') : recordsEmpty('Todavía no hay solicitudes de ausencias.')}</tbody></table></div></section>`;
    }

    function payrollPage() {
        const rows = state.payroll ?? [];
        const paid = rows.filter(row => normalized(row.estado).includes('pag')).length;
        return `${tablePageHeading('RETRIBUCIÓN Y BIENESTAR', 'Reconocer cada aporte.', `${rows.length} registros de nómina · ${paid} pagos registrados.`)}<section class="panel table-panel"><div class="panel-header"><div><h2 class="panel-title">Historial de nómina</h2><div class="panel-subtitle">Periodos y totales de pago registrados en el sistema.</div></div><span class="metric-icon icon-green">${icons.pay}</span></div><div class="table-scroll"><table><thead><tr><th>COLABORADOR</th><th>PERIODO</th><th>SALARIO BASE</th><th>BONIFICACIONES</th><th>DESCUENTOS</th><th>TOTAL A PAGAR</th><th>ESTADO</th></tr></thead><tbody>${rows.length ? rows.map(row => `<tr><td>${escapeHtml(row.empleado)}<span class="sub-cell">${escapeHtml(row.cedula)}</span></td><td>${dateFormat(row.periodoInicio, { month: 'short', year: 'numeric' })}</td><td>${money(row.salarioBase)}</td><td>${money(row.bonificaciones)}</td><td>${money(row.descuentos)}</td><td><strong>${money(row.totalPagar)}</strong></td><td>${statusMarkup(row.estado)}</td></tr>`).join('') : recordsEmpty('Todavía no hay pagos de nómina registrados.')}</tbody></table></div></section>`;
    }

    function money(value) {
        const number = Number(value);
        return Number.isFinite(number) ? new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD', minimumFractionDigits: 2 }).format(number) : '—';
    }

    function organizationPage() {
        const departments = state.organization?.departamentos ?? [];
        const jobs = state.organization?.cargos ?? [];
        return `${tablePageHeading('ESTRUCTURA DE EQUIPO', 'Crecer juntos, con claridad.', `${departments.length} departamento${departments.length === 1 ? '' : 's'} y ${jobs.length} cargo${jobs.length === 1 ? '' : 's'} en la organización.`)}<div class="org-grid">${departments.map(item => `<article class="org-card"><span class="org-avatar">${icons.team}</span><span>DEPARTAMENTO</span><strong>${escapeHtml(item.nombre)}</strong><small>${escapeHtml(item.colaboradores)} colaborador${Number(item.colaboradores) === 1 ? '' : 'es'}</small></article>`).join('')}${!departments.length ? '<article class="org-card"><span class="org-avatar">✳</span><span>DEPARTAMENTOS</span><strong>Tu organización</strong><small>La estructura aparecerá aquí al conectar la base de datos.</small></article>' : ''}</div><section class="panel table-panel"><div class="panel-header"><div><h2 class="panel-title">Cargos del equipo</h2><div class="panel-subtitle">Perfiles y personas en cada cargo.</div></div></div><div class="table-scroll"><table><thead><tr><th>CARGO</th><th>DESCRIPCIÓN</th><th>COLABORADORES</th></tr></thead><tbody>${jobs.length ? jobs.map(item => `<tr><td><strong>${escapeHtml(item.nombre)}</strong></td><td>${escapeHtml(item.descripcion ?? '—')}</td><td>${escapeHtml(item.colaboradores)}</td></tr>`).join('') : recordsEmpty('Aún no hay cargos registrados.')}</tbody></table></div></section>`;
    }

    const pages = { inicio: homePage, empleados: employeePage, asistencia: attendancePage, ausencias: requestsPage, nomina: payrollPage, organizacion: organizationPage };

    function render() {
        state.page = pages[state.page] ? state.page : 'inicio';
        $('#breadcrumb-current').textContent = pageNames[state.page];
        const content = $('#page-content');
        content.innerHTML = pages[state.page]();
        if (state.page === 'empleados') {
            const search = $('#employee-search');
            search?.addEventListener('input', event => {
                const caret = event.target.selectionStart;
                state.search = event.target.value;
                render();
                const nextSearch = $('#employee-search');
                nextSearch?.focus();
                nextSearch?.setSelectionRange(caret, caret);
            });
            $('#employee-filter')?.addEventListener('change', event => { state.filter = event.target.value; render(); });
        }
        document.querySelectorAll('.nav-link').forEach(link => link.classList.toggle('is-active', link.dataset.page === state.page));
        $('.sidebar').classList.remove('open');
        if (state.page === 'empleados') $('#employee-count').textContent = String(state.summary?.totalColaboradores ?? state.employees.length ?? '—');
        if (state.page === 'inicio') $('#requests-count').textContent = String(state.summary?.pendientes ?? '—');
    }

    async function refresh(action) {
        const result = await getData(action);
        switch (action) {
            case 'resumen': state.summary = result; break;
            case 'empleados': state.employees = result; break;
            case 'catalogos': state.catalogs = result; break;
            case 'asistencia': state.attendance = result; break;
            case 'solicitudes': state.requests = result; break;
            case 'nomina': state.payroll = result; break;
            case 'organizacion': state.organization = result; break;
        }
        return result;
    }

    async function loadPages() {
        showLoading();
        try {
            const actions = await Promise.all(['resumen', 'empleados', 'catalogos', 'asistencia', 'solicitudes', 'nomina', 'organizacion'].map(refresh));
            void actions;
            setConnection(true);
        } catch (error) {
            setConnection(false);
            notify(error.message, 'error');
        }
        render();
    }

    function openEmployeeDialog(person) {
        const dialog = $('#employee-dialog');
        const form = $('#employee-form');
        form.reset();
        const values = {
            id_cargo: person?.idCargo,
            id_departamento: person?.idDepartamento,
            id_horario: person?.idHorario
        };
        for (const [field, items] of Object.entries({ id_cargo: state.catalogs.cargos, id_departamento: state.catalogs.departamentos, id_horario: state.catalogs.horarios })) {
            const select = form.elements.namedItem(field);
            const label = field === 'id_cargo' ? 'cargo' : field === 'id_departamento' ? 'área' : 'horario';
            select.innerHTML = `<option value="">Seleccionar ${label}</option>${items.map(item => `<option value="${Number(item.id)}">${escapeHtml(item.nombre)}</option>`).join('')}`;
            select.value = values[field] ? String(values[field]) : '';
        }
        $('#modal-title').textContent = person ? 'Editar colaborador' : 'Nuevo colaborador';
        $('#form-id').value = String(person?.id ?? 0);
        for (const field of ['nombres', 'apellidos', 'cedula', 'correo', 'telefono', 'salario']) form.elements.namedItem(field).value = person?.[field] ?? '';
        const hireDate = parseDate(person?.fechaIngreso);
        form.elements.namedItem('fecha_ingreso').value = hireDate ? `${hireDate.getFullYear()}-${String(hireDate.getMonth() + 1).padStart(2, '0')}-${String(hireDate.getDate()).padStart(2, '0')}` : '';
        dialog.showModal();
    }

    function openPersonDetails(id) {
        const person = state.employees.find(item => Number(item.id) === Number(id));
        if (!person) return notify('No se encontró el perfil seleccionado.', 'error');
        $('#detail-title').textContent = 'Tu equipo, persona por persona';
        $('#detail-body').innerHTML = `<div class="detail-hero">${initialsAvatar(person)}<div><h3>${escapeHtml(fullName(person))}</h3><p>${escapeHtml(person.cargo ?? '—')} · ${escapeHtml(person.departamento ?? '—')}</p></div></div><div class="detail-fields"><div class="detail-field"><small>Correo electrónico</small><strong>${escapeHtml(person.correo)}</strong></div><div class="detail-field"><small>Teléfono</small><strong>${escapeHtml(person.telefono ?? 'No registrado')}</strong></div><div class="detail-field"><small>Cédula</small><strong>${escapeHtml(person.cedula)}</strong></div><div class="detail-field"><small>Fecha de ingreso</small><strong>${dateFormat(person.fechaIngreso, { day: 'numeric', month: 'long', year: 'numeric' })}</strong></div><div class="detail-field"><small>Estado</small><strong>${statusMarkup(person.estado)}</strong></div><div class="detail-field"><small>Salario mensual</small><strong>${money(person.salario)}</strong></div></div><div class="modal-footer"><button class="button button-soft" type="button" data-close>Cerrar</button><button class="button button-primary" type="button" data-action="edit-employee" data-id="${Number(person.id)}">${icons.edit} Editar colaborador</button></div>`;
        $('#detail-dialog').showModal();
    }

    function exportEmployees() {
        if (!state.employees.length) return notify('No hay colaboradores para exportar.', 'info');
        const columns = [['cedula','Cédula'], ['nombres','Nombres'], ['apellidos','Apellidos'], ['correo','Correo electrónico'], ['telefono','Teléfono'], ['cargo','Cargo'], ['departamento','Departamento'], ['fechaIngreso','Fecha de ingreso'], ['estado','Estado']];
        const escapeCell = value => `"${String(value ?? '').replace(/"/g, '""')}"`;
        const csv = '\ufeff' + [columns.map(column => escapeCell(column[1])).join(','), ...state.employees.map(row => columns.map(([key]) => escapeCell(key === 'fechaIngreso' ? dateFormat(row[key], { day: '2-digit', month: '2-digit', year: 'numeric' }) : row[key])).join(','))].join('\r\n');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = 'colaboradores-talento-humano.csv';
        link.click();
        URL.revokeObjectURL(link.href);
        notify('Directorio exportado en formato CSV.');
    }

    document.addEventListener('click', async event => {
        const navigation = event.target.closest('[data-navigate], .nav-link');
        if (navigation) {
            state.page = navigation.dataset.navigate || navigation.dataset.page;
            if (state.page === 'empleados') { state.search = ''; state.filter = 'todos'; }
            render();
            return;
        }
        const close = event.target.closest('[data-close]');
        if (close) { close.closest('dialog')?.close(); return; }
        const actionButton = event.target.closest('[data-action]');
        if (!actionButton) return;
        const action = actionButton.dataset.action;
        if (action === 'new-employee') {
            if (!state.catalogs.cargos.length || !state.catalogs.departamentos.length || !state.catalogs.horarios.length) return notify('Primero registra al menos un cargo, un departamento y un horario en la base de datos.', 'info');
            openEmployeeDialog(null);
        } else if (action === 'edit-employee') {
            const person = state.employees.find(item => Number(item.id) === Number(actionButton.dataset.id));
            if (!person) return notify('No se encontró el colaborador seleccionado.', 'error');
            $('#detail-dialog').close();
            openEmployeeDialog(person);
        } else if (action === 'view-employee') {
            openPersonDetails(actionButton.dataset.id);
        } else if (action === 'export') {
            exportEmployees();
        }
    });

    document.addEventListener('keydown', event => {
        const person = event.target.closest?.('[data-person]');
        if (person && (event.key === 'Enter' || event.key === ' ')) {
            event.preventDefault();
            openPersonDetails(person.dataset.person);
        }
    });

    document.addEventListener('click', event => {
        const person = event.target.closest('[data-person]');
        if (person && !event.target.closest('[data-action]')) openPersonDetails(person.dataset.person);
    });

    $('#employee-form').addEventListener('submit', async event => {
        event.preventDefault();
        const form = event.currentTarget;
        if (!form.reportValidity()) return;
        const button = $('#save-employee');
        button.disabled = true;
        button.textContent = 'Guardando…';
        const formData = new FormData(form);
        const payload = Object.fromEntries(formData.entries());
        payload.id = Number(payload.id || 0);
        payload.salario = String(payload.salario).replace(',', '.');
        try {
            const result = await postData('guardar-empleado', payload);
            $('#employee-dialog').close();
            await Promise.all(['resumen', 'empleados', 'organizacion'].map(refresh));
            setConnection(true);
            render();
            notify(result.mensaje);
        } catch (error) {
            notify(error.message, 'error');
        } finally {
            button.disabled = false;
            button.innerHTML = 'Guardar colaborador <span>→</span>';
        }
    });

    $('#menu-toggle').addEventListener('click', () => $('.sidebar').classList.toggle('open'));
    document.addEventListener('click', event => {
        if (window.innerWidth <= 760 && !event.target.closest('.sidebar, #menu-toggle') && $('.sidebar').classList.contains('open')) $('.sidebar').classList.remove('open');
    });

    for (const dialog of document.querySelectorAll('dialog')) {
        dialog.addEventListener('click', event => {
            if (event.target === dialog) dialog.close();
        });
        dialog.querySelectorAll('[data-close]').forEach(button => button.addEventListener('click', () => dialog.close()));
    }

    $('#today').textContent = dateFormat(new Date(), { day: 'numeric', month: 'long', year: 'numeric' });
    loadPages();
})();
