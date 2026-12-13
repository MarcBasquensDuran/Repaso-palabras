/* ═══════════════════════════════════════════════════════════════
   AVISO DIARIO EN GOOGLE CALENDAR

   Un evento que se repite cada día a la hora que elijas, con una
   notificación, para acordarte de hacer el repaso. Vive en un
   calendario aparte llamado «Vocabulario».

   Permiso calendar.app.created: la app solo puede tocar el calendario
   que ella misma crea. No ve ni modifica ninguno de los tuyos.
   Es el mismo sistema que usa tu Consola de inversión.
   ═══════════════════════════════════════════════════════════════ */
const Agenda = (() => {
  const API = 'https://www.googleapis.com/calendar/v3';
  /* Id fijo (solo letras a-v y números, como exige Google): así se actualiza sin duplicarse */
  const ID_EVENTO = 'vocabulariorepaso1';
  const BASE = { activo: false, puesto: false, hora: '20:00', calendarioId: '', ultima: '', error: '' };

  /* Siempre el mismo objeto (el de los ajustes), con lo que falte rellenado */
  function conf() {
    const aj = Store.ajustes();
    if (!aj.aviso) aj.aviso = {};
    Object.keys(BASE).forEach(k => { if (aj.aviso[k] === undefined) aj.aviso[k] = BASE[k]; });
    return aj.aviso;
  }
  const guardarConf = () => { Store.ajustes().mod = Date.now(); Store.guardar(); };

  const zona = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Madrid'; } catch (e) { return 'Europe/Madrid'; } };
  const urlApp = () => location.origin + location.pathname.replace(/index\.html$/, '');

  function asegurarCalendario() {
    const c = conf();
    const crear = () => Nube.api(`${API}/calendars`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ summary: 'Vocabulario', timeZone: zona(),
        description: 'Aviso diario de repaso de tu app Vocabulario. Puedes ocultarlo o cambiarle el color como cualquier calendario.' })
    }).then(r => r.json()).then(j => { conf().calendarioId = j.id; guardarConf(); return j.id; });
    if (!c.calendarioId) return crear();
    return Nube.api(`${API}/calendars/${encodeURIComponent(c.calendarioId)}`)
      .then(() => c.calendarioId)
      .catch(e => (e.status === 404 || e.status === 403 && /encuentra/.test(e.message)) ? crear() : Promise.reject(e));
  }

  /* El evento: hoy a esa hora (o mañana si ya pasó), 15 minutos, todos los días */
  function evento(hora) {
    const pad = n => String(n).padStart(2, '0');
    const ahora = new Date();
    const [h, m] = hora.split(':').map(Number);
    const ini = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate(), h, m);
    if (ini < ahora) ini.setDate(ini.getDate() + 1);
    const fin = new Date(ini.getTime() + 15 * 60000);
    const f = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:00`;
    return {
      id: ID_EVENTO,
      summary: '📖 Repaso de vocabulario',
      description: 'Abre tu app Vocabulario y haz el repaso de hoy (son unos minutos).\n\n' + urlApp() + '\n\nPara cambiar la hora o quitar este aviso: app → Ajustes → Aviso diario.',
      start: { dateTime: f(ini), timeZone: zona() },
      end: { dateTime: f(fin), timeZone: zona() },
      recurrence: ['RRULE:FREQ=DAILY'],
      reminders: { useDefault: false, overrides: [{ method: 'popup', minutes: 0 }] },
      source: { title: 'Vocabulario', url: urlApp() },
      transparency: 'transparent'
    };
  }

  function ponerEvento(calId) {
    const cuerpo = JSON.stringify(evento(conf().hora));
    const url = `${API}/calendars/${encodeURIComponent(calId)}/events`;
    const h = { 'Content-Type': 'application/json' };
    /* Primero se intenta actualizar; si no existe, se crea */
    return Nube.api(`${url}/${ID_EVENTO}`, { method: 'PUT', headers: h, body: cuerpo })
      .catch(e => {
        if (e.status !== 404 && e.status !== 410) throw e;
        return Nube.api(url, { method: 'POST', headers: h, body: cuerpo });
      });
  }

  function quitarEvento() {
    const c = conf();
    if (!c.calendarioId) return Promise.resolve();
    return Nube.api(`${API}/calendars/${encodeURIComponent(c.calendarioId)}/events/${ID_EVENTO}`, { method: 'DELETE' })
      .catch(e => { if (e.status !== 404 && e.status !== 410) throw e; });
  }

  /* Deja el calendario como dicen los ajustes. Hay que llamarlo desde un toque del usuario
     (la ventana de permisos de Google solo se abre así). */
  function aplicar() {
    const c = conf();
    if (!Nube.hayClientId()) return Promise.resolve({ estado: 'sin-configurar' });
    if (!c.activo && !c.puesto) return Promise.resolve({ estado: 'nada' });
    if (!navigator.onLine) { c.error = 'Sin conexión. Vuelve a intentarlo cuando tengas red.'; guardarConf(); return Promise.resolve({ estado: 'error', error: c.error }); }
    return Nube.pedirToken().then(ok => {
      if (!ok) throw new Error((Nube.estado().error || 'Google no ha dado permiso') + '. Para el aviso hace falta aceptar el permiso del calendario.');
      return c.activo ? asegurarCalendario().then(ponerEvento) : quitarEvento();
    }).then(() => {
      c.puesto = c.activo; c.error = ''; c.ultima = new Date().toISOString(); guardarConf();
      return { estado: 'ok' };
    }).catch(e => {
      c.error = e.message || 'No se ha podido actualizar el calendario'; guardarConf();
      return { estado: 'error', error: c.error };
    });
  }

  /* ---- En Ajustes ---- */
  function html() {
    const c = conf();
    if (!Nube.hayClientId()) return '<p class="mini">Hace falta el identificador de Google en <code>config.js</code> (el mismo que usa Drive).</p>';
    return `
      <label class="check"><input type="checkbox" id="aviso-on" ${c.activo ? 'checked' : ''}> Avisarme cada día para repasar</label>
      <label class="fila-aj">Hora del aviso <input type="time" id="aviso-hora" value="${Util.esc(c.hora)}" ${c.activo ? '' : 'disabled'}></label>
      <p class="mini">Crea en tu Google Calendar un calendario aparte, «Vocabulario», con un evento diario y una notificación. La app solo puede tocar ese calendario. La primera vez Google te pedirá permiso: acepta también la casilla del calendario.</p>
      ${c.puesto && !c.error ? `<p class="mini">✅ Aviso puesto a las ${Util.esc(c.hora)}${c.ultima ? ' · actualizado ' + new Date(c.ultima).toLocaleString('es-ES') : ''}</p>` : ''}
      ${c.error ? `<p class="error-txt">${Util.esc(c.error)}</p><button class="btn sec" data-accion="aviso-reintentar">Volver a intentarlo</button>` : ''}`;
  }

  return { conf, aplicar, html, evento, ID_EVENTO };
})();
