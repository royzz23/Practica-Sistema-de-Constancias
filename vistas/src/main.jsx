import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';

async function api(path, options = {}) {
  const response = await fetch('/api' + path, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'No se pudo completar la operación.');
  return data;
}

function niceDate(value) {
  if (!value) return '—';
  return new Intl.DateTimeFormat('es-PE', { dateStyle: 'medium' }).format(new Date(value.replace(' ', 'T')));
}

function App() {
  const [user, setUser] = useState(null);
  const [csrf, setCsrf] = useState('');
  const [types, setTypes] = useState([]);
  const [requests, setRequests] = useState([]);
  const [selected, setSelected] = useState('');
  const [credentials, setCredentials] = useState({ usuario: 'ana', clave: '' });
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('Todos');
  const [documentData, setDocumentData] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [notificationOpen, setNotificationOpen] = useState(false);
  const notificationIds = useRef(new Set());
  const notificationsLoaded = useRef(false);

  async function refresh(role = user && user.rol) {
    if (!role) return [];
    if (role === 'estudiante') {
      const [typeData, requestData] = await Promise.all([api('/tipos'), api('/solicitudes')]);
      setTypes(typeData.tipos);
      setRequests(requestData.solicitudes);
      return requestData.solicitudes;
    }
    const requestData = await api('/secretaria/solicitudes');
    setRequests(requestData.solicitudes);
    return requestData.solicitudes;
  }

  async function loadNotifications() {
    const data = await api('/notificaciones');
    const items = data.notificaciones || [];
    if (notificationsLoaded.current) {
      const incoming = items.find(item => !notificationIds.current.has(Number(item.id)) && !Number(item.leida));
      if (incoming) setNotice({ kind: 'success', text: incoming.titulo + ': ' + incoming.mensaje });
    }
    notificationIds.current = new Set(items.map(item => Number(item.id)));
    notificationsLoaded.current = true;
    setNotifications(items);
  }

  useEffect(() => {
    api('/session').then(async data => {
      setUser(data.user);
      setCsrf(data.csrf || '');
      if (data.user) await refresh(data.user.rol);
    }).catch(() => {});
  }, []);

  useEffect(() => {
    if (!user) return undefined;
    notificationsLoaded.current = false;
    notificationIds.current = new Set();
    loadNotifications().catch(() => {});
    const timer = setInterval(() => loadNotifications().catch(() => {}), 5000);
    return () => clearInterval(timer);
  }, [user && user.id, user && user.rol]);

  useEffect(() => {
    if (!user || user.rol !== 'estudiante') return undefined;
    const timer = setInterval(async () => {
      try {
        const data = await api('/solicitudes');
        setRequests(previous => {
          const oldStates = new Map(previous.map(row => [String(row.id), row.estado]));
          const newlyAttended = data.solicitudes.find(row => oldStates.get(String(row.id)) === 'Pendiente' && row.estado === 'Atendida');
          if (newlyAttended) {
            setNotice({ kind: 'success', text: 'Secretaría atendió tu solicitud ' + newlyAttended.codigo + '. Ya puedes abrir el modelo imprimible.' });
          }
          return data.solicitudes;
        });
      } catch {}
    }, 20000);
    return () => clearInterval(timer);
  }, [user && user.id, user && user.rol]);

  async function login(event) {
    event.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      const data = await api('/login', { method: 'POST', body: JSON.stringify(credentials) });
      if (!data.user || !data.user.rol) throw new Error('La API no devolvió el usuario. Reinicia el servidor PHP.');
      setUser(data.user);
      setCsrf(data.csrf);
      await refresh(data.user.rol);
    } catch (error) {
      setNotice({ kind: 'error', text: error.message });
    } finally {
      setBusy(false);
    }
  }

  function openDocument(row, kind) {
    setDocumentData({ ...row, kind, student: user });
  }

  async function createRequest(event) {
    event.preventDefault();
    if (!selected) return;
    setBusy(true);
    setNotice(null);
    try {
      const result = await api('/solicitudes', {
        method: 'POST',
        headers: { 'X-CSRF-Token': csrf },
        body: JSON.stringify({ tipo_id: Number(selected) }),
      });
      const updated = await refresh();
      const row = updated.find(item => Number(item.id) === Number(result.solicitud.id));
      setNotice({ kind: 'success', text: 'Solicitud recibida. Te avisaremos cuando Secretaría la atienda.' });
      setSelected('');
      if (row) openDocument(row, 'comprobante');
    } catch (error) {
      setNotice({ kind: 'error', text: error.message });
      await refresh().catch(() => {});
    } finally {
      setBusy(false);
    }
  }

  async function markAttended(id) {
    setBusy(true);
    setNotice(null);
    try {
      const result = await api('/secretaria/solicitudes/' + id + '/atender', {
        method: 'PATCH',
        headers: { 'X-CSRF-Token': csrf },
      });
      setNotice({ kind: 'success', text: 'Constancia modelo ' + result.constancia_codigo + ' generada y aviso enviado al portal del estudiante.' });
      await refresh();
    } catch (error) {
      setNotice({ kind: 'error', text: error.message });
    } finally {
      setBusy(false);
    }
  }

  async function markNotificationRead(id) {
    try {
      await api('/notificaciones/' + id + '/leer', { method: 'PATCH', headers: { 'X-CSRF-Token': csrf } });
      setNotifications(current => current.map(item => Number(item.id) === Number(id) ? { ...item, leida: 1 } : item));
    } catch (error) { setNotice({ kind: 'error', text: error.message }); }
  }

  async function markAllNotificationsRead() {
    try {
      await api('/notificaciones/leer-todas', { method: 'PATCH', headers: { 'X-CSRF-Token': csrf } });
      setNotifications(current => current.map(item => ({ ...item, leida: 1 })));
    } catch (error) { setNotice({ kind: 'error', text: error.message }); }
  }

  async function openNotification(item) {
    await markNotificationRead(item.id);
    setNotificationOpen(false);
    const row = requests.find(request => Number(request.id) === Number(item.solicitud_id));
    if (user.rol === 'estudiante' && row) openDocument(row, item.titulo.toLocaleLowerCase('es').includes('constancia') ? 'constancia' : 'comprobante');
    else if (user.rol === 'secretaria' && row) setSearch(row.codigo);
  }

  async function logout() {
    try { await api('/logout', { method: 'POST', headers: { 'X-CSRF-Token': csrf } }); } catch {}
    setUser(null);
    setRequests([]);
    setNotifications([]);
    setNotificationOpen(false);
    notificationIds.current = new Set();
    notificationsLoaded.current = false;
    setTypes([]);
    setCsrf('');
    setNotice(null);
    setDocumentData(null);
  }

  if (!user) return <main className="login-shell">
    <section className="login-card">
      <div className="brand-mark">BF</div>
      <p className="eyebrow">IESTP BENJAMÍN FRANKLIN</p>
      <h1>Solicitudes de<br /><em>constancias</em></h1>
      <p className="intro">Ingresa para registrar y consultar tus solicitudes académicas.</p>
      {notice && <div className={'notice ' + notice.kind} role="alert">{notice.text}</div>}
      <form onSubmit={login} className="login-form">
        <label>Usuario<input autoComplete="username" value={credentials.usuario} onChange={event => setCredentials({ ...credentials, usuario: event.target.value })} required /></label>
        <label>Contraseña<input type="password" autoComplete="current-password" value={credentials.clave} onChange={event => setCredentials({ ...credentials, clave: event.target.value })} required /></label>
        <button className="primary" disabled={busy}>{busy ? 'Ingresando…' : 'Ingresar'} <span>→</span></button>
      </form>
      <div className="demo-note"><strong>Cuenta de prueba</strong><br />Ana · <code>ana</code> / <code>12345</code><br />Secretaría · <code>secretaria</code> / <code>12345</code></div>
    </section>
    <div className="login-art"><div className="orb orb-one" /><div className="orb orb-two" /><div className="art-copy"><span>01 / SERVICIOS ACADÉMICOS</span><p>Una gestión clara,<br />desde la solicitud<br />hasta la atención.</p><small>Portal de Secretaría · Lima, Perú</small></div><div className="art-stamp">BF<br /><span>EST. 1987</span></div></div>
  </main>;

  const isStudent = user.rol === 'estudiante';
  const pendingCount = requests.filter(row => row.estado === 'Pendiente').length;
  const attendedRows = requests.filter(row => row.estado === 'Atendida');
  const attendedCount = attendedRows.length;
  const latestAttended = attendedRows[0];
  const unreadCount = notifications.filter(item => !Number(item.leida)).length;
  const query = search.trim().toLocaleLowerCase('es');
  const visibleRequests = requests.filter(row => {
    const statusMatches = statusFilter === 'Todos' || row.estado === statusFilter;
    const haystack = [row.codigo, row.tipo_codigo, row.tipo_nombre, row.estudiante_codigo, row.estudiante_nombre].join(' ').toLocaleLowerCase('es');
    return statusMatches && (!query || haystack.includes(query));
  });

  return <div className="app-shell">
    <aside className="sidebar">
      <div className="side-brand"><div className="brand-mark small">BF</div><div><strong>Benjamín Franklin</strong><span>Portal académico</span></div></div>
      <div className="side-label">MENÚ PRINCIPAL</div>
      <div className="nav-item active"><span className="nav-icon">▤</span>{isStudent ? 'Mis solicitudes' : 'Gestión de solicitudes'}</div>
      <div className="side-bottom"><div className="user-dot">{user.nombre.slice(0, 1)}</div><div className="user-details"><strong>{user.nombre}</strong><span>{isStudent ? user.codigo : 'Personal de Secretaría'}</span></div><button className="logout" onClick={logout} title="Cerrar sesión">↗</button></div>
    </aside>
    <main className="workspace">
      <header className="topbar"><span>GESTIÓN DE CONSTANCIAS</span><div className="topbar-actions"><div className="notification-wrap"><button className="bell-button" onClick={() => setNotificationOpen(value => !value)} aria-label="Notificaciones"><span aria-hidden="true">🔔</span>{unreadCount > 0 && <b>{unreadCount}</b>}</button>{notificationOpen && <div className="notification-panel"><div className="notification-panel-head"><strong>Notificaciones</strong>{unreadCount > 0 && <button onClick={markAllNotificationsRead}>Marcar todas leídas</button>}</div>{notifications.length === 0 ? <div className="notification-empty">Aún no tienes notificaciones.</div> : notifications.map(item => <button key={item.id} className={"notification-item " + (Number(item.leida) ? "read" : "unread")} onClick={() => openNotification(item)}><span className="notification-bullet" /><span className="notification-item-copy"><strong>{item.titulo}</strong><small>{item.mensaje}</small><time>{niceDate(item.created_at)}</time></span></button>)}</div>}</div><div className="user-chip"><span className="online-dot" />{user.nombre}</div></div></header>
      <section className="content">
        <div className="page-heading">
          <div><p className="eyebrow">{isStudent ? 'ÁREA DEL ESTUDIANTE' : 'ÁREA ADMINISTRATIVA'}</p><h1>{isStudent ? 'Mis solicitudes' : 'Gestión de solicitudes'}<span className="heading-dot">.</span></h1><p className="intro">{isStudent ? 'Registra un trámite, recibe actualizaciones y descarga un comprobante.' : 'Revisa la bandeja, atiende trámites y conserva el historial.'}</p></div>
          <div className="date-tag">{new Intl.DateTimeFormat('es-PE', { dateStyle: 'long' }).format(new Date())}</div>
        </div>

        {notice && <div className={'notice ' + notice.kind} role="status">{notice.text}</div>}

        <div className="stats-grid">
          <article className="stat-card"><span className="stat-icon">▤</span><div><small>TOTAL DE SOLICITUDES</small><strong>{requests.length.toString().padStart(2, '0')}</strong></div><span className="stat-caption">en el historial</span></article>
          <article className="stat-card"><span className="stat-icon amber">◷</span><div><small>PENDIENTES</small><strong>{pendingCount.toString().padStart(2, '0')}</strong></div><span className="stat-caption">por atender</span></article>
          <article className="stat-card"><span className="stat-icon green">✓</span><div><small>ATENDIDAS</small><strong>{attendedCount.toString().padStart(2, '0')}</strong></div><span className="stat-caption">con actualización</span></article>
        </div>

        {isStudent && latestAttended && <aside className="notification-card">
          <div className="notification-icon">✦</div><div className="notification-copy"><strong>Actualización de Secretaría</strong><p>Tu solicitud {latestAttended.codigo} fue atendida. Ya puedes abrir el modelo imprimible.</p></div>
          <button className="text-button" onClick={() => openDocument(latestAttended, 'constancia')}>Ver modelo →</button>
        </aside>}

        {isStudent && <section className="request-panel">
          <div className="panel-index">01</div><div className="request-copy"><p className="eyebrow">NUEVO TRÁMITE</p><h2>Solicita una constancia</h2><p>Elige el tipo. Al enviarlo, recibirás un comprobante y podrás seguir el estado.</p></div>
          <form className="request-form" onSubmit={createRequest}><label htmlFor="tipo">Tipo de constancia</label><div className="form-row"><select id="tipo" value={selected} onChange={event => setSelected(event.target.value)} required><option value="">Selecciona un tipo…</option>{types.map(type => <option key={type.id} value={type.id}>{type.codigo} · {type.nombre}</option>)}</select><button className="primary" disabled={busy || !selected}>{busy ? 'Enviando…' : 'Enviar solicitud'} <span>→</span></button></div></form>
        </section>}

        <section className="list-section">
          <div className="section-head"><div><p className="eyebrow">{isStudent ? 'TU HISTORIAL' : 'BANDEJA E HISTORIAL'}</p><h2>{isStudent ? 'Actividad reciente' : 'Solicitudes recibidas'}</h2></div><span className="count-pill">{visibleRequests.length} {visibleRequests.length === 1 ? 'registro' : 'registros'}</span></div>
          <div className="filter-bar"><label className="search-box"><span>⌕</span><input value={search} onChange={event => setSearch(event.target.value)} placeholder={isStudent ? 'Buscar por código o constancia' : 'Buscar estudiante, código o constancia'} /></label><select aria-label="Filtrar por estado" value={statusFilter} onChange={event => setStatusFilter(event.target.value)}><option>Todos</option><option>Pendiente</option><option>Atendida</option></select></div>
          {visibleRequests.length === 0 ? <div className="empty-state"><div className="empty-icon">✓</div><strong>{requests.length ? 'No encontramos coincidencias' : (isStudent ? 'Aún no tienes solicitudes' : 'Aún no hay solicitudes')}</strong><p>{requests.length ? 'Prueba con otra búsqueda o filtro.' : (isStudent ? 'Cuando registres un trámite, aparecerá aquí.' : 'Las solicitudes nuevas aparecerán en esta bandeja.')}</p></div> :
            <div className="table-wrap"><table><thead><tr><th>CÓDIGO</th>{!isStudent && <th>ESTUDIANTE</th>}<th>CONSTANCIA</th><th>FECHA</th><th>ESTADO</th><th>ACCIÓN</th></tr></thead><tbody>
              {visibleRequests.map(row => <tr key={row.id}>
                <td><code className="request-code">{row.codigo}</code>{!isStudent && <small>{row.estudiante_codigo}</small>}</td>
                {!isStudent && <td>{row.estudiante_nombre}</td>}
                <td><strong>{row.tipo_nombre}</strong><small>{row.tipo_codigo}</small></td>
                <td>{niceDate(row.created_at)}</td>
                <td><span className={'status ' + (row.estado === 'Atendida' ? 'done' : 'pending')}><i />{row.estado}</span></td>
                <td className="actions-cell">{isStudent ? <><button className="text-button" onClick={() => openDocument(row, 'comprobante')}>Comprobante</button>{row.estado === 'Atendida' && <button className="text-button" onClick={() => openDocument(row, 'constancia')}>Modelo imprimible</button>}</> : row.estado === 'Pendiente' ? <button className="text-button" onClick={() => markAttended(row.id)} disabled={busy}>Generar y enviar →</button> : <span className="action-done">✓ Registrada</span>}</td>
              </tr>)}
            </tbody></table></div>}
        </section>
        <footer>IESTP Benjamín Franklin <span>·</span> Solicitudes, avisos y comprobantes</footer>
      </section>
    </main>

    {documentData && <div className="print-modal" role="dialog" aria-modal="true" aria-label="Vista previa del documento">
      <div className="document-toolbar no-print"><div><strong>{documentData.kind === 'comprobante' ? 'Comprobante de solicitud' : 'Modelo de constancia'}</strong><span>Vista previa · Puedes imprimir o guardar como PDF</span></div><button className="close-document" onClick={() => setDocumentData(null)} aria-label="Cerrar">×</button></div>
      <article className="print-page">
        <div className="paper-brand"><div className="paper-mark">BF</div><div><strong>IESTP BENJAMÍN FRANKLIN</strong><span>SECRETARÍA ACADÉMICA · LIMA, PERÚ</span></div></div>
        <div className="paper-rule" />
        <p className="paper-kicker">{documentData.kind === 'comprobante' ? 'COMPROBANTE DIGITAL' : 'MODELO DEMOSTRATIVO'}</p>
        <h2>{documentData.kind === 'comprobante' ? 'Comprobante de solicitud' : 'Constancia de atención de trámite'}</h2>
        <p className="paper-lead">{documentData.kind === 'comprobante' ? 'Se confirma el registro de la siguiente solicitud en el sistema académico:' : 'Por medio del presente, se deja constancia únicamente de la atención del trámite que se detalla a continuación:'}</p>
        <div className="paper-details"><div><span>ESTUDIANTE</span><strong>{documentData.student.nombre}</strong></div><div><span>CÓDIGO DE ESTUDIANTE</span><strong>{documentData.student.codigo}</strong></div><div><span>TIPO DE CONSTANCIA</span><strong>{documentData.tipo_nombre}</strong></div><div><span>CÓDIGO DE SOLICITUD</span><strong>{documentData.codigo}</strong></div>{documentData.constancia_codigo && <div><span>CÓDIGO DE CONSTANCIA</span><strong>{documentData.constancia_codigo}</strong></div>}<div><span>FECHA DE REGISTRO</span><strong>{niceDate(documentData.created_at)}</strong></div><div><span>ESTADO</span><strong>{documentData.estado}</strong></div>{documentData.atendida_at && <div><span>FECHA DE ATENCIÓN</span><strong>{niceDate(documentData.atendida_at)}</strong></div>}</div>
        <p className="paper-body">{documentData.kind === 'comprobante' ? 'Conserva este comprobante para consultar el estado de tu trámite. La solicitud está registrada a nombre de la cuenta autenticada.' : 'Este modelo acredita la atención de una solicitud en el sistema. No certifica matrícula, estudios, notas ni récord académico, porque esos datos deben validarse por Secretaría antes de emitir una constancia oficial.'}</p>
        <div className="paper-signatures"><div><span>Documento generado por el sistema</span><strong>Secretaría Académica</strong></div><div><span>Referencia</span><strong>{documentData.codigo}</strong></div></div>
        <div className="paper-disclaimer">MODELO DEMOSTRATIVO · SIN VALIDEZ OFICIAL · Validar datos académicos, firmas y sello institucional antes de su uso oficial.</div>
      </article>
      <div className="document-actions no-print"><span>El modelo no reemplaza una constancia oficial firmada por el instituto.</span><button className="primary" onClick={() => window.print()}>Imprimir / Guardar PDF <span>↗</span></button></div>
    </div>}
  </div>;
}

createRoot(document.getElementById('root')).render(<App />);