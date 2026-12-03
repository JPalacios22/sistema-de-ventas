<%@ Page Language="VB" AutoEventWireup="false" CodeBehind="Default.aspx.vb" Inherits="Modulo_Recursos_Humanos._Default" ResponseEncoding="utf-8" Culture="es-EC" UICulture="es" %>
<!DOCTYPE html>
<html lang="es">
<head runat="server">
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="theme-color" content="#101b33" />
    <meta name="description" content="Panel de gestión de talento humano: colaboradores, asistencia, vacaciones y nómina." />
    <title>Talento · Recursos humanos</title>
    <link rel="stylesheet" href="Content/rrhh.css" />
    <script src="Scripts/rrhh.js" defer></script>
</head>
<body>
    <aside class="sidebar" id="sidebar">
        <a class="brand" href="#inicio" aria-label="Talento, inicio"><span class="brand-mark"><svg viewBox="0 0 40 40"><path d="M8 28c0-7 5-12 12-12s12 5 12 12M14 12a6 6 0 1 1 12 0"/><path d="M5 32h30"/></svg></span><span class="brand-word">talento<span>.</span><small>GESTIÓN HUMANA</small></span></a>
        <div class="side-caption">ESPACIO DE TRABAJO</div>
        <nav class="main-nav" aria-label="Navegación principal">
            <button class="nav-link is-active" data-page="inicio"><span class="nav-icon"><svg viewBox="0 0 24 24"><rect x="3" y="3" width="8" height="8" rx="2"/><rect x="14" y="3" width="7" height="5" rx="2"/><rect x="14" y="11" width="7" height="10" rx="2"/><rect x="3" y="14" width="8" height="7" rx="2"/></svg></span>Panel general</button>
            <button class="nav-link" data-page="empleados"><span class="nav-icon"><svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="4"/><path d="M2 21v-2a7 7 0 0 1 14 0v2M16 4a4 4 0 0 1 0 8m2 3a6 6 0 0 1 4 6"/></svg></span>Colaboradores<span class="nav-badge" id="employee-count">—</span></button>
            <button class="nav-link" data-page="asistencia"><span class="nav-icon"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg></span>Asistencia</button>
            <button class="nav-link" data-page="ausencias"><span class="nav-icon"><svg viewBox="0 0 24 24"><path d="M4 5h16M7 3v4m10-4v4M5 9h14v11H5z"/><path d="M9 14h6"/></svg></span>Vacaciones y permisos<span class="nav-badge nav-badge-warm" id="requests-count">—</span></button>
            <button class="nav-link" data-page="nomina"><span class="nav-icon"><svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="M3 10h18m-13 5h3"/></svg></span>Nómina</button>
            <button class="nav-link" data-page="organizacion"><span class="nav-icon"><svg viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="6" rx="2"/><rect x="3" y="15" width="8" height="6" rx="2"/><rect x="13" y="15" width="8" height="6" rx="2"/><path d="M12 10v3m-5 0h10"/></svg></span>Organización</button>
        </nav>
        <div class="sidebar-spacer"></div>
        <div class="side-help"><span class="help-icon">✳</span><strong>Un equipo que crece</strong><p>Cada gran equipo comienza con las personas adecuadas.</p><span class="help-sparkle">✦</span></div>
        <button class="profile-button" aria-label="Perfil de Recursos Humanos"><span class="avatar avatar-admin">RH</span><span class="profile-text"><strong>Recursos Humanos</strong><small>Administración</small></span><span class="profile-dots">···</span></button>
        <span class="side-version">MÓDULO RRHH <span>·</span> 1.0</span>
    </aside>
    <main class="workspace">
        <header class="topbar"><button class="icon-button menu-trigger" id="menu-toggle" aria-label="Abrir menú"><svg viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16"/></svg></button><div class="breadcrumb"><span>Módulo</span><span class="breadcrumb-chevron">/</span><strong id="breadcrumb-current">Panel general</strong></div><div class="topbar-actions"><span class="connection-pill" id="connection-status"><span class="status-dot"></span><span id="connection-text">Conectando</span></span><span class="today-chip" id="today"></span><button class="icon-button top-avatar" aria-label="Perfil">RH</button></div></header>
        <div class="page-area"><div class="notification" id="notification" role="status"></div><div id="page-content"></div><footer class="footer"><span>Talento <span class="footer-heart">✳</span> Gestión humana con propósito</span><span>Hecho para poner a las personas primero.</span></footer></div>
    </main>
    <dialog class="employee-dialog" id="employee-dialog" aria-labelledby="modal-title"><form id="employee-form" novalidate><div class="modal-header"><div><span class="eyebrow">FICHA DE PERSONAL</span><h2 id="modal-title">Nuevo colaborador</h2></div><button class="icon-button modal-close" type="button" data-close aria-label="Cerrar">✕</button></div><input id="form-id" name="id" type="hidden" value="0"/><div class="form-grid"><label>Nombres<input name="nombres" required maxlength="100" placeholder="Andrea Valentina" /></label><label>Apellidos<input name="apellidos" required maxlength="100" placeholder="García Moreno" /></label><label>Cédula<input name="cedula" required maxlength="20" placeholder="0000000000" /></label><label>Correo electrónico<input name="correo" type="email" required maxlength="100" placeholder="nombre@empresa.com" /></label><label>Teléfono<input name="telefono" maxlength="20" placeholder="099 000 0000" /></label><label>Cargo<select name="id_cargo" required><option value="">Seleccionar cargo</option></select></label><label>Departamento<select name="id_departamento" required><option value="">Seleccionar área</option></select></label><label>Horario<select name="id_horario" required><option value="">Seleccionar horario</option></select></label><label>Fecha de ingreso<input name="fecha_ingreso" type="date" required /></label><label>Salario mensual<input name="salario" type="number" min="0" step="0.01" required placeholder="0,00" /></label></div><div class="modal-footer"><span>La información se guarda directamente en el sistema.</span><button type="button" class="button button-soft" data-close>Cancelar</button><button class="button button-primary" id="save-employee" type="submit">Guardar colaborador <span>→</span></button></div></form></dialog>
    <dialog class="detail-dialog" id="detail-dialog" aria-labelledby="detail-title"><div class="modal-header"><div><span class="eyebrow">PERFIL DE COLABORADOR</span><h2 id="detail-title">Información personal</h2></div><button class="icon-button" type="button" data-close aria-label="Cerrar">✕</button></div><div id="detail-body"></div></dialog>
</body>
</html>
