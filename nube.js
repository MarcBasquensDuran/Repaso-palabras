/* ═══════════════ DRIVE ═══════════════
   Tus palabras viven en un único JSON dentro de una carpeta de tu Drive.
   Permiso drive.file: la app solo ve los archivos que ella misma crea,
   nunca el resto de tu Drive.

   Cómo se juntan dos aparatos: cada palabra lleva la hora de su último
   cambio y, si una palabra se tocó en los dos sitios, gana el cambio más
   reciente. Las palabras borradas dejan una marca con la hora del borrado
   para que no resuciten desde el otro aparato. */
const Nube = (() => {
  const SCOPE_DRIVE = 'https://www.googleapis.com/auth/drive.file';
  /* Solo los calendarios que crea la app: no ve ni toca ninguno de los tuyos */
  const SCOPE_AGENDA = 'https://www.googleapis.com/auth/calendar.app.created';
  /* El permiso de calendario solo se pide si usas el aviso diario (o hay que quitarlo) */
  const scopes = () => {
    const a = (typeof Store !== 'undefined' && Store.ajustes && Store.ajustes().aviso) || {};
    return a.activo || a.puesto ? SCOPE_DRIVE + ' ' + SCOPE_AGENDA : SCOPE_DRIVE;
  };
  const KEY_EST = 'VOCAB_V1_NUBE';
  const cfg = () => Object.assign({ clientId: '', archivo: 'vocabulario.json', carpeta: 'Vocabulario' }, window.CONFIG || {});

  let token = null, expira = 0, cliente = null, sincronizando = false, pendiente = null, scopeActual = '', scopeConcedido = '';
  let est = { conectado: false, ultima: '', archivoId: '', carpetaId: '', error: '', ultimaCopia: '' };
  try { est = Object.assign(est, JSON.parse(localStorage.getItem(KEY_EST) || '{}')); } catch (e) {}
  const guardarEstado = () => { try { localStorage.setItem(KEY_EST, JSON.stringify(est)); } catch (e) {} };

  const hayClientId = () => !!(cfg().clientId || '').trim();
  const tokenVivo = () => token && Date.now() < expira - 60000;

  function iniciar() {
    /* Si cambian los permisos que hacen falta, se rehace el cliente */
    if ((cliente && scopeActual === scopes()) || !hayClientId()) return;
    if (!(window.google && google.accounts && google.accounts.oauth2)) return;
    scopeActual = scopes();
    cliente = google.accounts.oauth2.initTokenClient({
      client_id: cfg().clientId, scope: scopeActual,
      callback: r => {
        const f = pendiente; pendiente = null;
        if (r && r.access_token) {
          token = r.access_token; scopeConcedido = r.scope || scopeActual;
          expira = Date.now() + Number(r.expires_in || 3600) * 1000;
          est.conectado = true; est.error = ''; guardarEstado();
          if (f) f(true);
        } else if (f) f(false);
      },
      error_callback: e => {
        est.error = (e && e.type === 'popup_closed') ? 'Has cerrado la ventana de Google' :
                    (e && e.type === 'popup_failed_to_open') ? 'El móvil ha bloqueado la ventana de Google. Vuelve a pulsar «Sincronizar».' :
                    'Google no ha dado permiso';
        guardarEstado();
        const f = pendiente; pendiente = null; if (f) f(false);
      }
    });
  }

  function pedirToken() {
    return new Promise(res => {
      iniciar();
      if (!cliente) {
        est.error = hayClientId() ? 'Google todavía no ha cargado. Comprueba la conexión y vuelve a intentarlo.' : 'Falta el identificador de Google en config.js';
        return res(false);
      }
      /* Permisos nuevos (el calendario): el token viejo no sirve y hay que preguntar */
      const nuevos = !!scopeConcedido && scopeActual.split(' ').some(x => !scopeConcedido.split(' ').includes(x));
      if (nuevos) { token = null; expira = 0; }
      if (tokenVivo()) return res(true);
      pendiente = res;
      try { cliente.requestAccessToken({ prompt: est.conectado && !nuevos ? '' : 'consent' }); }
      catch (e) { pendiente = null; res(false); }
    });
  }

  /* Google explica en la respuesta qué ha pasado: se cuenta en castellano y con el arreglo */
  function api(url, opts) {
    const servicio = /googleapis\.com\/calendar/.test(url) ? 'Calendar' : 'Drive';
    return fetch(url, Object.assign({}, opts, {
      headers: Object.assign({ Authorization: 'Bearer ' + token }, (opts || {}).headers || {})
    })).then(r => {
      if (r.status === 401) { token = null; expira = 0; throw fallo('La sesión de Google ha caducado. Vuelve a intentarlo.', 401); }
      if (r.ok) return r;
      return r.text().then(t => {
        let j = null; try { j = JSON.parse(t); } catch (e) {}
        const err = (j && j.error) || {};
        const razon = ((err.errors && err.errors[0]) || {}).reason || (err.details && (err.details.find(d => d.reason) || {}).reason) || '';
        throw fallo(explicar(r.status, razon, err.message || '', servicio), r.status);
      });
    });
  }
  const fallo = (msg, status) => Object.assign(new Error(msg), { status });

  function explicar(estado, razon, dice, servicio) {
    const nombre = servicio === 'Calendar' ? 'Google Calendar API' : 'Google Drive API';
    const permiso = servicio === 'Calendar' ? 'calendario' : 'Drive';
    if (estado === 403 && (razon === 'accessNotConfigured' || razon === 'SERVICE_DISABLED' || /SERVICE_DISABLED|has not been used in project|is disabled/i.test(dice)))
      return `Falta activar la ${nombre} en tu proyecto de Google. Entra en console.cloud.google.com, busca «${nombre}» en la Biblioteca de APIs, pulsa «Habilitar» y vuelve a intentarlo (es el mismo proyecto que usa tu Consola de inversión).`;
    if (estado === 403 && (razon === 'insufficientPermissions' || razon === 'ACCESS_TOKEN_SCOPE_INSUFFICIENT' || /insufficient|scope/i.test(dice)))
      return `No le has dado permiso de ${permiso}. Vuelve a intentarlo y, en la ventana de Google, marca la casilla del ${permiso} antes de aceptar.`;
    if (estado === 403 && /rateLimit|userRateLimit/i.test(razon))
      return 'Google está limitando las peticiones. Espera un minuto y vuelve a intentarlo.';
    if (estado === 404) return `${servicio === 'Calendar' ? 'El calendario' : 'Drive'} no encuentra eso. Si lo borraste a mano, vuelve a intentarlo y se crea de nuevo.`;
    if (estado >= 500) return `Google está dando problemas ahora mismo (${estado}). Inténtalo dentro de un rato.`;
    return `${servicio === 'Calendar' ? 'El calendario' : 'Drive'} ha respondido ${estado}${dice ? ': ' + dice : ''}`;
  }

  function buscar(q, campos) {
    return api('https://www.googleapis.com/drive/v3/files?q=' + encodeURIComponent(q) +
      '&spaces=drive&fields=' + encodeURIComponent('files(' + campos + ')') + '&pageSize=50')
      .then(r => r.json()).then(j => j.files || []);
  }

  function asegurarCarpeta() {
    const comprobar = est.carpetaId
      ? api('https://www.googleapis.com/drive/v3/files/' + est.carpetaId + '?fields=id,trashed')
          .then(r => r.json()).then(f => (f && !f.trashed) ? f.id : '').catch(() => '')
      : Promise.resolve('');
    return comprobar.then(id => {
      if (id) return id;
      const n = cfg().carpeta.replace(/'/g, "\\'");
      return buscar(`name='${n}' and mimeType='application/vnd.google-apps.folder' and trashed=false`, 'id')
        .then(fs => fs.length ? fs[0].id :
          api('https://www.googleapis.com/drive/v3/files?fields=id', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name: cfg().carpeta, mimeType: 'application/vnd.google-apps.folder' })
          }).then(r => r.json()).then(j => j.id));
    }).then(id => { est.carpetaId = id; guardarEstado(); return id; });
  }

  function buscarArchivo(carpetaId) {
    const n = cfg().archivo.replace(/'/g, "\\'");
    return buscar(`name='${n}' and '${carpetaId}' in parents and trashed=false`, 'id,modifiedTime')
      .then(fs => fs.length ? fs[0] : null);
  }

  const descargar = id => api('https://www.googleapis.com/drive/v3/files/' + id + '?alt=media').then(r => r.json());

  function subir(datos, id, nombre, carpetaId) {
    const meta = id ? { name: nombre } : { name: nombre, parents: [carpetaId] };
    const lim = '-------vocabulario' + Date.now();
    const cuerpo = `--${lim}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n` + JSON.stringify(meta) +
      `\r\n--${lim}\r\nContent-Type: application/json\r\n\r\n` + JSON.stringify(datos) + `\r\n--${lim}--`;
    return api('https://www.googleapis.com/upload/drive/v3/files' + (id ? '/' + id : '') + '?uploadType=multipart&fields=id', {
      method: id ? 'PATCH' : 'POST',
      headers: { 'Content-Type': 'multipart/related; boundary=' + lim },
      body: cuerpo
    }).then(r => r.json());
  }

  /* Una copia con fecha al día, como mucho; se conservan las quince últimas */
  function copiaDelDia(datos, carpetaId) {
    const hoy = Util.hoy();
    if (est.ultimaCopia === hoy) return Promise.resolve();
    return subir(datos, null, `copia-${hoy}.json`, carpetaId)
      .then(() => { est.ultimaCopia = hoy; guardarEstado(); })
      .then(() => buscar(`name contains 'copia-' and '${carpetaId}' in parents and trashed=false`, 'id,name'))
      .then(fs => Promise.all(fs.sort((a, b) => b.name.localeCompare(a.name)).slice(15)
        .map(f => api('https://www.googleapis.com/drive/v3/files/' + f.id, { method: 'DELETE' }).catch(() => {}))))
      .catch(() => {});
  }

  function sincronizar() {
    if (sincronizando) return Promise.resolve({ estado: 'ocupado' });
    if (!hayClientId()) return Promise.resolve({ estado: 'sin-configurar' });
    if (!navigator.onLine) { est.error = 'Sin conexión: se sincronizará cuando vuelvas a tener red.'; guardarEstado(); App.pintarNube(); return Promise.resolve({ estado: 'sin-red' }); }
    sincronizando = true; App.pintarNube('sincronizando');
    let carpeta;
    return pedirToken().then(ok => {
      if (!ok) throw new Error(est.error || 'No se ha podido entrar en Google');
      return asegurarCarpeta();
    }).then(c => { carpeta = c; return buscarArchivo(c); })
    .then(meta => {
      if (!meta) return { remoto: null };
      est.archivoId = meta.id;
      return descargar(meta.id).then(remoto => ({ remoto }));
    }).then(({ remoto }) => {
      const res = remoto ? Store.fusionarCon(remoto) : { cambios: 0 };
      const datos = Store.get();
      return copiaDelDia(datos, carpeta)
        .then(() => subir(datos, remoto ? est.archivoId : null, cfg().archivo, carpeta))
        .then(f => { est.archivoId = f.id || est.archivoId; return res; });
    }).then(res => {
      est.ultima = new Date().toISOString(); est.error = ''; guardarEstado();
      sincronizando = false; App.pintarNube(); App.refrescar();
      return Object.assign({ estado: 'ok' }, res);
    }).catch(e => {
      est.error = e.message || String(e); guardarEstado();
      sincronizando = false; App.pintarNube();
      return { estado: 'error', error: est.error };
    });
  }

  function desconectar() {
    if (token && window.google && google.accounts && google.accounts.oauth2) {
      try { google.accounts.oauth2.revoke(token, () => {}); } catch (e) {}
    }
    token = null; expira = 0; scopeConcedido = ''; est.conectado = false; est.error = ''; guardarEstado(); App.pintarNube();
  }

  return { sincronizar, desconectar, hayClientId, estado: () => est, ocupado: () => sincronizando, api, pedirToken, scopes };
})();
