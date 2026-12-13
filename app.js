/* ═══════════════════════════════════════════════════════════════
   VOCABULARIO · lógica de la app
   ═══════════════════════════════════════════════════════════════ */

/* ───────────── Utilidades ───────────── */
const Util = (() => {
  const dos = n => String(n).padStart(2, '0');
  const fecha = d => d.getFullYear() + '-' + dos(d.getMonth() + 1) + '-' + dos(d.getDate());
  const hoy = () => fecha(new Date());
  const sumarDias = (iso, n) => { const [a, m, d] = iso.split('-').map(Number); return fecha(new Date(a, m - 1, d + n)); };
  const diasEntre = (a, b) => {
    const [y1, m1, d1] = a.split('-').map(Number), [y2, m2, d2] = b.split('-').map(Number);
    return Math.round((new Date(y2, m2 - 1, d2) - new Date(y1, m1 - 1, d1)) / 86400000);
  };
  /* Clave de una palabra: minúsculas y sin tildes, pero la ñ se queda */
  const clave = s => String(s || '').toLowerCase().trim().normalize('NFD')
    .replace(/ñ/g, 'ñ').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ');
  const sinTildes = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const barajar = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const azar = a => a[Math.floor(Math.random() * a.length)];
  const fechaBonita = iso => {
    if (!iso) return '—';
    const d = diasEntre(hoy(), iso);
    if (d <= 0) return 'hoy';
    if (d === 1) return 'mañana';
    if (d < 30) return `en ${d} días`;
    if (d < 60) return 'en un mes';
    if (d < 365) return `en ${Math.round(d / 30)} meses`;
    return 'en más de un año';
  };
  const plural = (n, uno, varios) => n + ' ' + (n === 1 ? uno : varios);
  return { hoy, sumarDias, diasEntre, clave, sinTildes, esc, barajar, azar, fechaBonita, plural };
})();

/* ───────────── Datos ───────────── */
const Store = (() => {
  const KEY = 'VOCAB_V1';
  const SEMILLA_TS = Date.UTC(2026, 11, 10);   /* hora de las fichas iniciales */
  let D = null;

  const ajustesBase = () => ({
    nuevasDia: 10,
    tipos: { tarjeta: true, eleccion: true, hueco: true, confusas: true, escribir: true },
    mod: 0
  });
  const srsBase = () => ({ n: 0, int: 0, fac: 2.5, prox: '', ult: '', ok: 0, mal: 0 });

  function deSemilla(e) {
    return {
      id: e.id, p: e.p, cat: e.cat || '', def: e.def || [], ej: e.ej || [], etq: e.etq || [],
      conf: e.conf || e.rel || [], sin: e.sin || [], etim: e.etim || '', dom: false,
      enf: !!e.enf, nota: e.nota || '', orig: e.orig || '', aviso: e.aviso || '',
      orden: e.orden || 0, frases: [], creada: SEMILLA_TS, mod: SEMILLA_TS, srs: srsBase()
    };
  }

  function nuevo() {
    const d = { version: 1, palabras: {}, borradas: {}, ajustes: ajustesBase(), historial: {}, creado: Date.now() };
    (window.PALABRAS_INICIALES || []).forEach(e => { d.palabras[e.id] = deSemilla(e); });
    return d;
  }

  function cargar() {
    try { D = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { D = null; }
    if (!D || !D.palabras) { D = nuevo(); guardar(); }
    D.borradas = D.borradas || {}; D.historial = D.historial || {};
    D.ajustes = Object.assign(ajustesBase(), D.ajustes || {});
    D.ajustes.tipos = Object.assign(ajustesBase().tipos, D.ajustes.tipos || {});
    cargarNormalizar();
  }

  function guardar() {
    try { localStorage.setItem(KEY, JSON.stringify(D)); }
    catch (e) { alert('No se ha podido guardar en el móvil: ' + e.message); }
  }

  const lista = () => Object.values(D.palabras).sort((a, b) => (a.orden - b.orden) || a.id.localeCompare(b.id, 'es'));
  const tieneFicha = w => w.def && w.def.length > 0 && w.def.some(x => x.trim());
  const toca = w => { w.mod = Date.now(); };

  function maxOrden() { return Object.values(D.palabras).reduce((m, w) => Math.max(m, w.orden || 0), 0); }

  /* Busca por la palabra entera o por cualquiera de sus partes («afanar / afanarse») */
  function buscar(texto) {
    const k = Util.clave(texto);
    if (D.palabras[k]) return D.palabras[k];
    return Object.values(D.palabras).find(w => w.p.split(' / ').some(p => Util.clave(p) === k)) || null;
  }

  function anadir(p, extra) {
    p = String(p || '').trim();
    if (!p) throw new Error('Escribe la palabra');
    if (buscar(p)) throw new Error('«' + p + '» ya está en tu lista');
    const id = Util.clave(p);
    const w = Object.assign(deSemilla({ id, p, orden: maxOrden() + 1 }), extra || {});
    w.creada = Date.now(); w.mod = Date.now();
    D.palabras[id] = w; delete D.borradas[id];
    guardar(); return w;
  }

  function borrar(id) {
    const w = D.palabras[id]; if (!w) return;
    delete D.palabras[id]; D.borradas[id] = Date.now();
    Object.values(D.palabras).forEach(o => ['conf', 'sin'].forEach(c => {
      const antes = o[c].length;
      o[c] = o[c].filter(t => Util.clave(t) !== id && !w.p.split(' / ').some(x => Util.clave(x) === Util.clave(t)));
      if (o[c].length !== antes) toca(o);
    }));
    guardar();
  }

  /* «conf» y «sin» guardan textos: si el texto es una palabra de tu lista, se enlaza con ella */
  const mismo = (a, b) => { const x = buscar(a), y = buscar(b); return x && y ? x.id === y.id : Util.clave(a) === Util.clave(b); };
  const resolver = lista => (lista || []).map(t => ({ t, w: buscar(t) }));
  /* Las que se confunden y tienen ficha (para el ejercicio) */
  const confusas = w => resolver(w.conf).map(r => r.w).filter(o => o && o.id !== w.id && tieneFicha(o));

  /* Enlaces simétricos: si A se confunde con B, B se confunde con A (igual con los sinónimos) */
  function enlazar(w, campo, textos) {
    (textos || []).map(t => String(t).trim()).filter(Boolean).forEach(t => {
      if (mismo(t, w.p) || w[campo].some(x => mismo(x, t))) return;
      w[campo].push(t);
    });
    w[campo].forEach(t => {
      const o = buscar(t);
      if (o && o.id !== w.id && !o[campo].some(x => mismo(x, w.p))) { o[campo].push(w.p); toca(o); }
    });
  }
  /* Quita un enlace en los dos sentidos */
  function desenlazar(w, campo, t) {
    w[campo] = w[campo].filter(x => !mismo(x, t));
    const o = buscar(t);
    if (o && o[campo].some(x => mismo(x, w.p))) { o[campo] = o[campo].filter(x => !mismo(x, w.p)); toca(o); }
  }
  /* Al renombrar una palabra, actualiza las que la nombran */
  function renombrarEnlaces(viejo, nuevo) {
    Object.values(D.palabras).forEach(o => ['conf', 'sin'].forEach(c => {
      if (o[c].some(t => Util.clave(t) === Util.clave(viejo))) { o[c] = o[c].map(t => Util.clave(t) === Util.clave(viejo) ? nuevo : t); toca(o); }
    }));
  }

  /* ---- Importar fichas que te prepara Claude ---- */
  function importar(texto) {
    let t = String(texto || '').trim().replace(/^```[a-z]*\s*/i, '').replace(/```\s*$/, '').trim();
    let j;
    try { j = JSON.parse(t); }
    catch (e) { throw new Error('El texto no es un archivo de fichas válido. Copia o descarga el archivo entero que te pasé.'); }
    if (j && j.palabras && j.ajustes && j.historial) throw new Error('Esto es una copia de seguridad completa. Para recuperarla usa «Restaurar desde copia».');
    const items = Array.isArray(j) ? j : (j.palabras || j.fichas || []);
    if (!items.length) throw new Error('No encuentro ninguna ficha dentro.');
    const comoLista = v => Array.isArray(v) ? v.map(String).filter(x => x.trim()) : (v ? String(v).split(/\s*\/\/\s*|\n+/).filter(x => x.trim()) : []);
    let nuevas = 0, actualizadas = 0; const pendRel = [];
    const comoTexto = v => v == null ? null : String(v);
    items.forEach(it => {
      const p = String(it.palabra || it.p || '').trim(); if (!p) return;
      let w = buscar(p);
      if (!w) { w = deSemilla({ id: Util.clave(p), p, orden: maxOrden() + 1 }); w.creada = Date.now(); D.palabras[w.id] = w; delete D.borradas[w.id]; nuevas++; }
      else actualizadas++;
      const cat = it.categoria || it.cat; if (cat != null) w.cat = String(cat);
      const def = comoLista(it.definiciones || it.def); if (def.length) w.def = def;
      const ej = comoLista(it.ejemplos || it.ej); if (ej.length) w.ej = ej;
      const etq = comoLista(it.etiquetas || it.etq); if (etq.length) w.etq = Array.from(new Set(w.etq.concat(etq.map(x => x.replace(/^#/, '').toLowerCase()))));
      if (it.aviso != null) w.aviso = String(it.aviso);
      const etim = comoTexto(it.etimologia != null ? it.etimologia : it.etim); if (etim != null) w.etim = etim.trim();
      if (it.dificil === true || it.enf === true) w.enf = true;
      if (it.forma && String(it.forma).trim() && String(it.forma).trim() !== w.p) { w.orig = w.orig || w.p; w.p = String(it.forma).trim(); }
      toca(w);
      pendRel.push([w, comoLista(it.se_confunde_con || it.confusables || it.relacionadas || it.rel || it.conf), comoLista(it.sinonimos || it.sin)]);
    });
    pendRel.forEach(([w, c, s]) => { enlazar(w, 'conf', c); enlazar(w, 'sin', s); });
    guardar();
    return { nuevas, actualizadas };
  }

  /* ---- Juntar con lo que hay en Drive ---- */
  function fusionarCon(R) {
    if (!R || !R.palabras) return { cambios: 0 };
    let cambios = 0;
    const borr = Object.assign({}, R.borradas || {});
    Object.entries(D.borradas).forEach(([k, t]) => { borr[k] = Math.max(t, borr[k] || 0); });
    const ids = new Set(Object.keys(D.palabras).concat(Object.keys(R.palabras)));
    ids.forEach(id => {
      const a = D.palabras[id], b = R.palabras[id];
      let g = a && b ? ((b.mod || 0) > (a.mod || 0) ? b : a) : (a || b);
      if (g !== a) cambios++;
      if (borr[id] && borr[id] >= (g.mod || 0)) { if (a) cambios++; delete D.palabras[id]; return; }
      D.palabras[id] = g;
    });
    D.borradas = borr;
    if (R.ajustes && (R.ajustes.mod || 0) > (D.ajustes.mod || 0)) D.ajustes = Object.assign(ajustesBase(), R.ajustes);
    Object.entries(R.historial || {}).forEach(([dia, h]) => {
      const l = D.historial[dia] || { rep: 0, ok: 0, nuevas: 0 };
      D.historial[dia] = { rep: Math.max(l.rep || 0, h.rep || 0), ok: Math.max(l.ok || 0, h.ok || 0), nuevas: Math.max(l.nuevas || 0, h.nuevas || 0) };
    });
    cargarNormalizar(); guardar();
    return { cambios };
  }
  /* Normaliza y migra: el antiguo «rel» (relacionadas) pasa a «conf» (se confunden) */
  function cargarNormalizar() {
    Object.values(D.palabras).forEach(w => {
      w.srs = Object.assign(srsBase(), w.srs || {}); w.frases = w.frases || []; w.etq = w.etq || []; w.def = w.def || []; w.ej = w.ej || [];
      if (Array.isArray(w.rel)) { w.conf = Array.from(new Set((w.conf || []).concat(w.rel))); delete w.rel; }
      w.conf = w.conf || []; w.sin = w.sin || []; w.etim = w.etim || ''; w.dom = !!w.dom;
    });
  }

  function reemplazar(nuevoD) {
    if (!nuevoD || !nuevoD.palabras) throw new Error('No es una copia de seguridad de esta app.');
    D = nuevoD; guardar(); cargar();
  }

  function hist(dia) { return D.historial[dia] || (D.historial[dia] = { rep: 0, ok: 0, nuevas: 0 }); }

  cargar();
  return {
    get: () => D, guardar, lista, tieneFicha, toca, buscar, anadir, borrar, enlazar, desenlazar, renombrarEnlaces, resolver, confusas, mismo, importar,
    fusionarCon, reemplazar, hist, srsBase,
    ajustes: () => D.ajustes,
    palabra: id => D.palabras[id]
  };
})();

/* ───────────── Repaso espaciado ─────────────
   Cada palabra guarda un intervalo en días. «La sabía» lo multiplica,
   «Me costó» lo alarga poco y «No la sabía» lo reinicia. Las marcadas
   como difíciles (el «?» de tu lista) avanzan más despacio. */
const SRS = (() => {
  function calcular(w, q) {
    const s = Object.assign({}, w.srs);
    let int;
    if (q === 0) { int = 0; s.fac = Math.max(1.3, s.fac - 0.2); }
    else if (q === 1) { int = s.n === 0 ? 1 : Math.max(s.int + 1, Math.round(s.int * 1.2)); s.fac = Math.max(1.3, s.fac - 0.15); }
    else { int = s.n === 0 ? 2 : s.n === 1 ? 4 : Math.round(Math.max(s.int, 1) * s.fac); s.fac = Math.min(3, s.fac + 0.05); }
    if (w.enf && int > 1) int = Math.max(1, Math.round(int * 0.6));
    int = Math.min(int, 365);
    return { s, int };
  }
  /* Lo que mostraría cada botón: «mañana», «en 4 días»… */
  function vista(w, q) { const { int } = calcular(w, q); return q === 0 ? 'hoy otra vez' : Util.fechaBonita(Util.sumarDias(Util.hoy(), int)); }

  function aplicar(w, q, { repetida } = {}) {
    const hoy = Util.hoy();
    const h = Store.hist(hoy);
    const primera = w.srs.n === 0 && !w.srs.ult;
    if (repetida) {
      /* Segunda vuelta de una que fallaste hoy: si ahora sale, vuelve mañana */
      if (q > 0) { w.srs.int = 1; w.srs.prox = Util.sumarDias(hoy, 1); }
    } else {
      const { s, int } = calcular(w, q);
      w.srs = s; w.srs.int = int;
      if (q > 0) w.srs.n += 1; else w.srs.n = 0;
      w.srs.prox = Util.sumarDias(hoy, Math.max(int, q === 0 ? 1 : int));
      h.rep += 1; if (q > 0) h.ok += 1;
      if (primera) h.nuevas += 1;
    }
    if (q > 0) w.srs.ok += 1; else w.srs.mal += 1;
    w.srs.ult = hoy;
    Store.toca(w); Store.guardar();
  }

  /* Práctica libre: no mueve el calendario, salvo para adelantar las que fallas */
  function practicaLibre(w, q) {
    const hoy = Util.hoy();
    if (q > 0) w.srs.ok += 1; else {
      w.srs.mal += 1;
      const man = Util.sumarDias(hoy, 1);
      if (w.srs.n > 0 && (!w.srs.prox || w.srs.prox > man)) w.srs.prox = man;
    }
    Store.hist(hoy).rep += 1; if (q > 0) Store.hist(hoy).ok += 1;
    Store.toca(w); Store.guardar();
  }

  const nivel = w => w.dom ? 'asentada' : !w.srs.ult ? 'nueva' : w.srs.int >= 21 ? 'asentada' : 'aprendiendo';
  return { aplicar, practicaLibre, vista, nivel };
})();

/* ───────────── Ejercicios ───────────── */
const Ejercicios = (() => {
  const conFicha = () => Store.lista().filter(Store.tieneFicha);
  /* Las que entran en el repaso: con ficha y sin marcar como «Ya la domino» */
  const enRepaso = () => conFicha().filter(w => !w.dom);
  const grupoCat = c => {
    c = (c || '').toLowerCase();
    if (/^(tr|intr|prnl)/.test(c) || /verbo/.test(c)) return 'v';
    if (/^adj/.test(c)) return 'adj';
    if (/^adv|loc/.test(c)) return 'adv';
    return 's';
  };
  const partes = w => w.p.split(' / ').map(s => s.trim()).filter(Boolean);
  const reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  /* Tapa la palabra dentro de su propia definición para no regalar la respuesta */
  function taparEn(texto, w) {
    let t = texto;
    partes(w).forEach(p => {
      const base = p.replace(/[-.!¡]/g, '');
      if (base.length < 2) return;
      /* Palabras cortas: solo la palabra exacta (y su plural); largas: también sus formas */
      const patron = base.length <= 4 ? reEsc(base) + '(?:s|es)?(?!\\p{L})' : reEsc(base.slice(0, base.length - 2)) + '\\p{L}*';
      t = t.replace(new RegExp('(^|[^\\p{L}])(' + patron + ')', 'giu'), (m, a) => a + '…');
    });
    return t;
  }

  function distractores(w, n, preferidos) {
    /* Nunca un sinónimo como opción incorrecta: sería otra respuesta válida */
    const sins = Store.resolver(w.sin).map(r => r.w).filter(Boolean).map(o => o.id);
    const conf = Store.confusas(w).map(o => o.id);
    const todos = conFicha().filter(o => o.id !== w.id && !sins.includes(o.id) && !o.sin.some(t => Store.mismo(t, w.p)));
    const elegidos = [];
    (preferidos || []).forEach(id => { const o = Store.palabra(id); if (o && Store.tieneFicha(o) && elegidos.length < n && !elegidos.includes(o)) elegidos.push(o); });
    const g = grupoCat(w.cat);
    const mismos = Util.barajar(todos.filter(o => grupoCat(o.cat) === g && !conf.includes(o.id) && !elegidos.includes(o)));
    const otros = Util.barajar(todos.filter(o => !elegidos.includes(o) && !mismos.includes(o)));
    for (const o of mismos.concat(otros)) { if (elegidos.length >= n) break; elegidos.push(o); }
    return elegidos;
  }

  /* Qué ejercicio toca para esta palabra */
  function elegirTipo(w, forzar) {
    if (forzar) return forzar;
    const t = Store.ajustes().tipos;
    if (!w.srs.ult) return 'tarjeta';      /* la primera vez, tarjeta para recordar */
    const pesos = [];
    if (t.tarjeta) pesos.push(['tarjeta', 30]);
    if (t.eleccion) pesos.push(['eleccion', 22]);
    if (t.hueco && w.ej.some(e => /\{[^}]+\}/.test(e))) pesos.push(['hueco', 22]);
    if (t.confusas && Store.confusas(w).length) pesos.push(['confusas', 26]);
    if (t.escribir && w.srs.n >= 2) pesos.push(['escribir', 14]);
    if (!pesos.length) return 'tarjeta';
    const total = pesos.reduce((s, p) => s + p[1], 0);
    let r = Math.random() * total;
    for (const [k, v] of pesos) { r -= v; if (r <= 0) return k; }
    return pesos[0][0];
  }

  /* Comprueba lo escrito: tilde mal = casi; letras mal = fallo */
  function comprobarEscrito(w, txt) {
    const t = String(txt || '').trim().toLowerCase().replace(/\s+/g, ' ');
    if (!t) return 0;
    const ps = partes(w).map(p => p.toLowerCase());
    if (ps.includes(t)) return 2;
    if (ps.some(p => Util.sinTildes(p) === Util.sinTildes(t))) return 1;
    return 0;
  }

  return { taparEn, distractores, elegirTipo, comprobarEscrito, partes, conFicha, enRepaso };
})();

/* ───────────── Sesión de repaso ───────────── */
const Sesion = (() => {
  let S = null;

  function pendientesHoy() {
    const hoy = Util.hoy();
    const todas = Ejercicios.enRepaso();
    const debidas = todas.filter(w => w.srs.prox && w.srs.prox <= hoy)
      .sort((a, b) => (b.enf - a.enf) || a.srs.prox.localeCompare(b.srs.prox));
    const sinEmpezar = todas.filter(w => !w.srs.ult && !w.srs.prox);
    const cupo = Math.max(0, (Store.ajustes().nuevasDia || 0) - (Store.hist(hoy).nuevas || 0));
    const nuevas = sinEmpezar.slice(0, cupo);
    return { debidas, nuevas, sinEmpezar: sinEmpezar.length };
  }

  function construirCola(debidas, nuevas) {
    const cola = []; let i = 0, j = 0;
    while (i < debidas.length || j < nuevas.length) {
      for (let k = 0; k < 3 && i < debidas.length; k++) cola.push({ id: debidas[i++].id });
      if (j < nuevas.length) cola.push({ id: nuevas[j++].id });
    }
    return cola;
  }

  function empezarDiario() {
    const { debidas, nuevas } = pendientesHoy();
    if (!debidas.length && !nuevas.length) return false;
    S = { modo: 'diario', cola: construirCola(debidas, nuevas), total: debidas.length + nuevas.length, hechas: 0, ok: 0, mal: 0, falladas: [] };
    return true;
  }

  function empezarLibre(palabras, titulo, forzarTipo) {
    const ws = Util.barajar(palabras.filter(w => Store.tieneFicha(w) && !w.dom)).slice(0, 20);
    if (!ws.length) return false;
    S = { modo: 'libre', titulo, forzar: forzarTipo || null, cola: ws.map(w => ({ id: w.id })), total: ws.length, hechas: 0, ok: 0, mal: 0, falladas: [] };
    return true;
  }

  function actual() {
    if (!S) return null;
    while (S.cola.length && !Store.palabra(S.cola[0].id)) S.cola.shift();
    if (!S.cola.length) return null;
    const c = S.cola[0];
    const w = Store.palabra(c.id);
    if (!c.tipo) c.tipo = c.repetida ? 'tarjeta' : Ejercicios.elegirTipo(w, S.forzar === 'confusas' && !Store.confusas(w).length ? 'eleccion' : S.forzar);
    return { c, w };
  }

  function responder(q) {
    const { c, w } = actual();
    if (S.modo === 'diario') SRS.aplicar(w, q, { repetida: c.repetida });
    else SRS.practicaLibre(w, q);
    S.cola.shift();
    if (!c.repetida) { S.hechas += 1; if (q > 0) S.ok += 1; else S.mal += 1; }
    if (q === 0) {
      if (!S.falladas.includes(w.id)) S.falladas.push(w.id);
      /* Vuelve a salir dentro de unas pocas tarjetas, como mucho dos veces más */
      const vueltas = (c.vueltas || 0) + 1;
      if (vueltas <= 2) S.cola.splice(Math.min(4, S.cola.length), 0, { id: w.id, repetida: true, vueltas });
    }
  }

  return { pendientesHoy, empezarDiario, empezarLibre, actual, responder, get: () => S, terminar: () => { const r = S; S = null; return r; } };
})();

/* ───────────── Interfaz ───────────── */
const App = (() => {
  const $ = s => document.querySelector(s);
  const E = Util.esc;
  let pestana = 'hoy', filtro = 'todas', etiqueta = '', busqueda = '';

  /* ---- piezas de presentación ---- */
  const marcarEj = (t, hueco) => E(t).replace(/\{([^}]+)\}/g, (m, x) => hueco ? '<span class="hueco">   </span>' : '<b>' + x + '</b>');
  const listaDefs = (defs, w) => {
    const d = w ? defs.map(x => Ejercicios.taparEn(x, w)) : defs;
    return d.length > 1 ? '<ol class="defs">' + d.map(x => '<li>' + E(x) + '</li>').join('') + '</ol>' : '<p class="defs uno">' + E(d[0] || '') + '</p>';
  };
  const etiquetaDificil = w => w.enf ? '<span class="chip dif" title="Difícil">?</span>' : '';
  const enlaceRAE = w => 'https://dle.rae.es/' + encodeURIComponent(Ejercicios.partes(w)[0].replace(/^¡|!$/g, '').replace(/-$/, ''));

  /* ---- Pronunciación (voz del propio móvil) ---- */
  const hayVoz = () => 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
  function hablar(id) {
    const w = Store.palabra(id); if (!w || !hayVoz()) return;
    const u = new SpeechSynthesisUtterance(Ejercicios.partes(w).map(x => x.replace(/^-|-$/g, '')).join('. '));
    u.lang = 'es-ES'; u.rate = 0.9;
    const voces = speechSynthesis.getVoices();
    const v = voces.find(x => x.lang === 'es-ES') || voces.find(x => /^es/i.test(x.lang));
    if (v) u.voice = v;
    speechSynthesis.cancel(); speechSynthesis.speak(u);
  }
  const botonVoz = w => hayVoz() ? `<button class="voz" data-hablar="${E(w.id)}" aria-label="Escuchar la pronunciación">🔊</button>` : '';

  /* ---- Imagen: solo para cosas que se pueden ver ---- */
  const ETQ_IMAGEN = ['planta', 'ave', 'animal', 'arquitectura', 'arte', 'mineral', 'militar'];
  function enlaceImagen(w) {
    const etq = w.etq.find(t => ETQ_IMAGEN.includes(t));
    if (!etq) return '';
    const q = Ejercicios.partes(w)[0].replace(/^¡|!$/g, '') + ' ' + etq;
    return `<a class="btn sec" href="https://www.google.com/search?tbm=isch&q=${encodeURIComponent(q)}" target="_blank" rel="noopener">🖼️ Ver imagen</a>`;
  }

  /* Lista de palabras enlazadas: las de tu lista se pueden abrir */
  const enlaces = lista => Store.resolver(lista).map(r => r.w ? `<a href="#" data-abrir="${E(r.w.id)}">${E(r.w.p)}</a>` : E(r.t)).join(', ');
  const lineaEtim = w => w.etim ? `<div class="etim">${E(w.etim)}</div>` : '';

  function fichaCompleta(w, { conAcciones = true, conCabecera = true } = {}) {
    return `${conCabecera ? `
      <div class="ficha-cab">
        <h2 class="palabra">${E(w.p)} ${etiquetaDificil(w)} ${botonVoz(w)}</h2>
        <div class="cat">${E(w.cat)}${w.etq.length ? ' · ' + w.etq.map(E).join(', ') : ''}</div>
        ${lineaEtim(w)}
      </div>` : lineaEtim(w)}
      ${Store.tieneFicha(w) ? listaDefs(w.def) : '<p class="aviso">Sin ficha todavía. Usa «Copiar pendientes» para pedírmela, o ábrela en la RAE.</p>'}
      ${w.ej.length ? '<div class="ejemplos">' + w.ej.map(x => '<p>' + marcarEj(x) + '</p>').join('') + '</div>' : ''}
      ${w.aviso ? '<p class="aviso">' + E(w.aviso) + '</p>' : ''}
      ${w.conf.length ? '<p class="rels">⇄ No confundir con: ' + enlaces(w.conf) + '</p>' : ''}
      ${w.sin.length ? '<p class="rels">≈ Sinónimos: ' + enlaces(w.sin) + '</p>' : ''}
      ${w.nota ? '<p class="nota">📝 ' + E(w.nota) + '</p>' : ''}
      ${w.frases.length ? '<div class="frases"><div class="mini">Mis frases</div>' + w.frases.map(f => '<p>«' + E(f.t) + '»</p>').join('') + '</div>' : ''}
      ${conAcciones ? `<div class="acciones-ficha">
        <a class="btn sec" href="${enlaceRAE(w)}" target="_blank" rel="noopener">Ver en la RAE ↗</a>
        ${enlaceImagen(w)}
        <button class="btn sec" data-frase="${E(w.id)}">✍️ Mi frase</button>
      </div>` : ''}`;
  }

  /* ---- Nube ---- */
  function pintarNube(estado) {
    const b = $('#btn-nube'); if (!b) return;
    const e = Nube.estado();
    b.classList.toggle('girando', estado === 'sincronizando');
    b.classList.toggle('error', !!e.error && estado !== 'sincronizando');
    b.classList.toggle('apagada', !Nube.hayClientId() || !e.conectado);
    if (pestana === 'ajustes') pintarAjustesNube();
  }
  function pintarAjustesNube() {
    const c = $('#nube-estado'); if (!c) return;
    const e = Nube.estado();
    if (!Nube.hayClientId()) { c.innerHTML = '<p>Falta el identificador de Google en <code>config.js</code>. Mientras tanto, todo se guarda solo en este móvil.</p>'; return; }
    c.innerHTML = `
      <p>${e.conectado ? '✅ Conectada a tu Google Drive (carpeta «' + E((window.CONFIG || {}).carpeta || 'Vocabulario') + '»).' : 'Sin conectar: tus palabras solo están en este móvil.'}</p>
      ${e.ultima ? '<p class="mini">Última sincronización: ' + new Date(e.ultima).toLocaleString('es-ES') + '</p>' : ''}
      ${e.error ? '<p class="error-txt">' + E(e.error) + '</p>' : ''}
      <div class="fila">
        <button class="btn" data-accion="sincronizar">${e.conectado ? 'Sincronizar ahora' : 'Conectar con Drive'}</button>
        ${e.conectado ? '<button class="btn sec" data-accion="desconectar">Desconectar</button>' : ''}
      </div>`;
  }
  function sincronizar() {
    Nube.sincronizar().then(r => {
      if (r.estado === 'ok') aviso('Sincronizado con Drive' + (r.cambios ? ' · ' + Util.plural(r.cambios, 'cambio traído', 'cambios traídos') : ''));
      else if (r.estado === 'error') aviso(r.error, true);
      else if (r.estado === 'sin-red') aviso('Sin conexión. Lo intentaré cuando vuelvas a tener red.', true);
      else if (r.estado === 'sin-configurar') aviso('Falta el identificador de Google en config.js', true);
    });
  }

  /* ---- Aviso flotante ---- */
  let tAviso = null;
  function aviso(txt, malo) {
    const a = $('#aviso'); a.textContent = txt; a.className = 'visible' + (malo ? ' malo' : '');
    clearTimeout(tAviso); tAviso = setTimeout(() => { a.className = ''; }, malo ? 5000 : 2600);
  }

  /* ════════ Pestaña HOY ════════ */
  function racha() {
    const H = Store.get().historial; let d = Util.hoy(), n = 0;
    if (!(H[d] && H[d].rep)) d = Util.sumarDias(d, -1);
    while (H[d] && H[d].rep) { n++; d = Util.sumarDias(d, -1); }
    return n;
  }

  function pintarHoy() {
    const { debidas, nuevas, sinEmpezar } = Sesion.pendientesHoy();
    const todas = Store.lista();
    const pend = todas.filter(w => !Store.tieneFicha(w));
    const niveles = { nueva: 0, aprendiendo: 0, asentada: 0 };
    todas.filter(Store.tieneFicha).forEach(w => niveles[SRS.nivel(w)]++);
    const total = todas.length || 1;
    const h = Store.hist(Util.hoy());
    const r = racha();
    const fichas = Ejercicios.conFicha();
    const alAzar = fichas.length ? Util.azar(fichas) : null;
    const dif = fichas.filter(w => w.enf && !w.dom), conf = fichas.filter(w => !w.dom && Store.confusas(w).length);
    const hayAlgo = debidas.length + nuevas.length;
    $('#vista').innerHTML = `
      <section class="tarjeta principal">
        <div class="mini">${new Date().toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })}</div>
        ${hayAlgo ? `
          <div class="cifras">
            <div><span class="num">${debidas.length}</span><span>para repasar</span></div>
            <div><span class="num">${nuevas.length}</span><span>nuevas</span></div>
          </div>
          <button class="btn grande" data-accion="empezar">Empezar repaso</button>`
        : `<p class="todo-al-dia">✓ Todo al día${h.rep ? ': hoy has repasado ' + Util.plural(h.rep, 'palabra', 'palabras') : ''}.</p>
           <button class="btn grande sec" data-accion="libre-todas">Practicar igualmente</button>`}
        <div class="racha">${r ? '🔥 ' + Util.plural(r, 'día seguido', 'días seguidos') : 'Empieza hoy tu racha de días'}${h.rep && hayAlgo ? ' · hoy llevas ' + h.rep : ''}</div>
      </section>

      ${pend.length ? `<section class="tarjeta pendientes">
        <p><b>${Util.plural(pend.length, 'palabra', 'palabras')} sin ficha.</b> Cópialas y pégamelas en el chat para que te prepare las fichas.</p>
        <button class="btn sec" data-accion="copiar-pendientes">📋 Copiar pendientes</button>
      </section>` : ''}

      <section class="tarjeta">
        <h3>Tu progreso</h3>
        <div class="barra">
          <span class="b-asentada" style="width:${niveles.asentada / total * 100}%"></span>
          <span class="b-aprendiendo" style="width:${niveles.aprendiendo / total * 100}%"></span>
          <span class="b-nueva" style="width:${niveles.nueva / total * 100}%"></span>
          <span class="b-pend" style="width:${pend.length / total * 100}%"></span>
        </div>
        <ul class="leyenda">
          <li><i class="b-asentada"></i>Asentadas <b>${niveles.asentada}</b></li>
          <li><i class="b-aprendiendo"></i>Aprendiendo <b>${niveles.aprendiendo}</b></li>
          <li><i class="b-nueva"></i>Sin empezar <b>${niveles.nueva}</b></li>
          ${pend.length ? `<li><i class="b-pend"></i>Sin ficha <b>${pend.length}</b></li>` : ''}
        </ul>
        ${sinEmpezar && Store.ajustes().nuevasDia ? `<p class="mini">Al ritmo de ${Store.ajustes().nuevasDia} nuevas al día, en unos ${Math.ceil(sinEmpezar / Store.ajustes().nuevasDia)} días habrás empezado todas. Puedes cambiar el ritmo en Ajustes.</p>` : ''}
      </section>

      <section class="tarjeta">
        <h3>Práctica libre</h3>
        <p class="mini">20 palabras al azar. No cambia tu calendario de repaso, salvo para adelantar las que falles.</p>
        <div class="rejilla">
          <button class="btn sec" data-accion="libre-dificiles" ${dif.length ? '' : 'disabled'}>? Difíciles <small>${dif.length}</small></button>
          <button class="btn sec" data-accion="libre-confusas" ${conf.length ? '' : 'disabled'}>⇄ Se confunden <small>${conf.length}</small></button>
          <button class="btn sec" data-accion="libre-falladas">✗ Más falladas</button>
          <button class="btn sec" data-accion="libre-todas">🎲 Al azar</button>
        </div>
      </section>

      ${alAzar ? `<section class="tarjeta azar" data-abrir="${E(alAzar.id)}">
        <div class="mini">Palabra al azar · toca para abrirla</div>
        <div class="palabra">${E(alAzar.p)}</div>
        <p>${E(alAzar.def[0])}</p>
      </section>` : ''}`;
  }

  /* ════════ Pestaña PALABRAS ════════ */
  function pintarPalabras() {
    const todas = Store.lista();
    const pend = todas.filter(w => !Store.tieneFicha(w));
    const etiquetas = Array.from(new Set(todas.flatMap(w => w.etq))).sort((a, b) => a.localeCompare(b, 'es'));
    $('#vista').innerHTML = `
      <div class="buscador">
        <input id="buscar" type="search" placeholder="Buscar entre ${todas.length} palabras…" value="${E(busqueda)}" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false">
      </div>
      <div class="chips">
        ${[['todas', 'Todas'], ['pendientes', 'Sin ficha · ' + pend.length], ['dificiles', '? Difíciles'], ['confusas', '⇄ Se confunden'], ['frases', '✍️ Con frase mía'], ['dominadas', '✓ Ya las domino']]
          .map(([k, t]) => `<button class="chip-f ${filtro === k ? 'on' : ''}" data-filtro="${k}">${t}</button>`).join('')}
        <select id="sel-etq"><option value="">Etiqueta…</option>${etiquetas.map(t => `<option ${t === etiqueta ? 'selected' : ''}>${E(t)}</option>`).join('')}</select>
      </div>
      ${filtro === 'frases' ? `<button class="btn sec ancho" data-accion="copiar-frases">📋 Copiar mis frases para revisar</button>`
        : pend.length ? `<button class="btn sec ancho" data-accion="copiar-pendientes">📋 Copiar ${Util.plural(pend.length, 'pendiente', 'pendientes')} para Claude</button>` : ''}
      <ul id="lista" class="lista"></ul>
      <button class="fab" data-accion="anadir" aria-label="Apuntar palabra">＋</button>`;
    pintarLista();
  }

  function pintarLista() {
    const ul = $('#lista'); if (!ul) return;
    const q = Util.clave(busqueda);
    let ws = Store.lista();
    if (filtro === 'pendientes') ws = ws.filter(w => !Store.tieneFicha(w));
    if (filtro === 'dificiles') ws = ws.filter(w => w.enf);
    if (filtro === 'confusas') ws = ws.filter(w => w.conf.length);
    if (filtro === 'dominadas') ws = ws.filter(w => w.dom);
    if (filtro === 'frases') ws = ws.filter(w => w.frases.length);
    if (etiqueta) ws = ws.filter(w => w.etq.includes(etiqueta));
    if (q) ws = ws.filter(w => Util.clave(w.p).includes(q) || Util.clave(w.def.join(' ')).includes(q));
    ul.innerHTML = ws.length ? ws.map(w => {
      const niv = Store.tieneFicha(w) ? SRS.nivel(w) : 'pend';
      return `<li data-abrir="${E(w.id)}">
        <i class="punto n-${niv}"></i>
        <div><span class="p">${E(w.p)}</span> ${etiquetaDificil(w)} <span class="c">${E(w.cat)}</span>
        <div class="d">${Store.tieneFicha(w) ? E(w.def[0]) : '<em>Sin ficha</em>'}</div></div></li>`;
    }).join('') : '<li class="vacio">No hay palabras con ese filtro.</li>';
  }

  /* ════════ Pestaña AJUSTES ════════ */
  function pintarAjustes() {
    const a = Store.ajustes();
    const tipos = [['tarjeta', 'Palabra → significado (tarjeta)'], ['eleccion', 'Significado → palabra (elegir entre cuatro)'], ['hueco', 'Completar la frase'], ['confusas', 'Palabras que se confunden'], ['escribir', 'Escribir la palabra (con tildes)']];
    $('#vista').innerHTML = `
      <section class="tarjeta"><h3>Drive</h3><div id="nube-estado"></div></section>

      <section class="tarjeta"><h3>Aviso diario</h3><div id="aviso-cuerpo">${Agenda.html()}</div></section>

      <section class="tarjeta">
        <h3>Repaso</h3>
        <label class="fila-aj">Palabras nuevas al día
          <span class="stepper"><button data-paso="-1">−</button><b id="nuevas-dia">${a.nuevasDia}</b><button data-paso="1">＋</button></span></label>
        <div class="mini">Tipos de ejercicio:</div>
        ${tipos.map(([k, t]) => `<label class="check"><input type="checkbox" data-tipo="${k}" ${a.tipos[k] ? 'checked' : ''}> ${t}</label>`).join('')}
      </section>

      <section class="tarjeta">
        <h3>Importar fichas</h3>
        <p class="mini">Para las fichas que te prepare Claude: elige el archivo que te pase o pega aquí su contenido.</p>
        <div class="fila">
          <label class="btn sec">📄 Elegir archivo<input type="file" id="arch-import" accept=".json,.txt,application/json,text/plain" hidden></label>
          <button class="btn sec" data-accion="pegar-import">📋 Pegar texto</button>
        </div>
        <textarea id="txt-import" rows="5" placeholder="Pega aquí las fichas…" hidden></textarea>
        <button class="btn" id="btn-import" data-accion="importar-texto" hidden>Importar</button>
      </section>

      <section class="tarjeta">
        <h3>Mis frases</h3>
        <p class="mini">Las frases que escribes con tus palabras. Cópialas y pégamelas en el chat para que te diga si las usas bien.</p>
        <button class="btn sec" data-accion="copiar-frases" ${Store.lista().some(w => w.frases.length) ? '' : 'disabled'}>📋 Copiar mis frases para revisar</button>
      </section>

      <section class="tarjeta">
        <h3>Copias de seguridad</h3>
        <p class="mini">Si conectas Drive, cada día se guarda allí una copia con fecha (se conservan las 15 últimas). Además puedes guardar una a mano:</p>
        <div class="fila">
          <button class="btn sec" data-accion="exportar">⬇️ Descargar copia</button>
          <label class="btn sec">⬆️ Restaurar desde copia<input type="file" id="arch-restaurar" accept=".json,application/json" hidden></label>
        </div>
      </section>

      <section class="tarjeta mini">
        Vocabulario · ${Store.lista().length} palabras.<br>
        Definiciones y ejemplos redactados por Claude a partir de tu lista; contrástalos con el botón «Ver en la RAE».
      </section>`;
    pintarAjustesNube();
  }

  /* ════════ Ficha (hoja inferior) ════════ */
  function abrirFicha(id) {
    const w = Store.palabra(id); if (!w) return;
    const s = w.srs;
    hoja(`
      ${fichaCompleta(w)}
      <div class="progreso-ficha mini">
        ${!Store.tieneFicha(w) ? '' : w.dom ? `✓ Ya la dominas: no sale en el repaso · aciertos ${s.ok} · fallos ${s.mal}` : (s.ult ? `Próximo repaso: <b>${Util.fechaBonita(s.prox)}</b> · aciertos ${s.ok} · fallos ${s.mal}` : 'Todavía no ha entrado en el repaso.')}
        ${w.orig ? `<br>En tu lista: «${E(w.orig)}»` : ''}
      </div>
      <div class="acciones-ficha">
        <button class="btn sec" data-dificil="${E(w.id)}">${w.enf ? 'Quitar de difíciles' : '? Marcar difícil'}</button>
        ${Store.tieneFicha(w) ? `<button class="btn sec" data-dominar="${E(w.id)}">${w.dom ? '↩︎ Devolver al repaso' : '✓ Ya la domino'}</button>` : ''}
        <button class="btn sec" data-editar="${E(w.id)}">Editar</button>
      </div>`);
  }

  function hoja(html) {
    $('#hoja-cont').innerHTML = html;
    $('#hoja').classList.add('abierta');
    $('#hoja-cont').scrollTop = 0;
  }
  const cerrarHoja = () => $('#hoja').classList.remove('abierta');

  function formulario(w, relleno) {
    const nueva = !w;
    w = w || Object.assign({ p: '', cat: '', def: [], ej: [], etq: [], nota: '', enf: false, conf: [], sin: [], etim: '' }, relleno || {});
    hoja(`
      <h2>${nueva ? 'Apuntar palabra' : 'Editar «' + E(w.p) + '»'}</h2>
      <form id="form-palabra" data-id="${E(w.id || '')}">
        <label>Palabra<span class="campo-mic"><input name="p" value="${E(w.p)}" required autocomplete="off" autocapitalize="off" spellcheck="false">${Reconocedor ? '<button type="button" class="mic" data-accion="dictar" aria-label="Dictar la palabra">🎤</button>' : ''}</span></label>
        <label>Tu nota (opcional)<input name="nota" value="${E(w.nota)}" placeholder="p. ej. planta, matiz que me sorprendió…"></label>
        <label class="check"><input type="checkbox" name="enf" ${w.enf ? 'checked' : ''}> ? Me cuesta: repasarla más</label>
        ${nueva ? '<p class="mini">Basta con la palabra. Quedará «sin ficha» hasta que me la pases con «Copiar pendientes»; si quieres, puedes escribir ya la definición abriendo «Más campos».</p>' : ''}
        <details ${nueva ? '' : 'open'}>
          <summary>Más campos</summary>
          <label>Categoría<input name="cat" value="${E(w.cat)}" placeholder="adj., m., f., tr.…"></label>
          <label>Etimología<input name="etim" value="${E(w.etim)}" placeholder="Del latín…"></label>
          <label>Definiciones (una por línea)<textarea name="def" rows="3">${E(w.def.join('\n'))}</textarea></label>
          <label>Ejemplos (uno por línea; la palabra entre {llaves})<textarea name="ej" rows="3">${E(w.ej.join('\n'))}</textarea></label>
          <label>Etiquetas (separadas por comas)<input name="etq" value="${E(w.etq.join(', '))}"></label>
          <label>No confundir con (separadas por comas)<input name="conf" value="${E(Store.resolver(w.conf).map(r => r.w ? r.w.p : r.t).join(', '))}"></label>
          <label>Sinónimos (separados por comas)<input name="sin" value="${E(Store.resolver(w.sin).map(r => r.w ? r.w.p : r.t).join(', '))}"></label>
        </details>
        <div class="acciones-ficha">
          <button class="btn" type="submit">Guardar</button>
          ${nueva ? '' : `<button class="btn peligro" type="button" data-borrar="${E(w.id)}">Borrar</button>`}
        </div>
      </form>`);
    setTimeout(() => { if (nueva && !w.p) $('#form-palabra [name=p]').focus(); }, 250);
  }

  function guardarFormulario(f) {
    const v = n => f.elements[n].value;
    const lineas = n => v(n).split('\n').map(s => s.trim()).filter(Boolean);
    const datos = { nota: v('nota').trim(), enf: f.elements.enf.checked, cat: v('cat').trim(), etim: v('etim').trim(), def: lineas('def'), ej: lineas('ej'),
      etq: v('etq').split(',').map(s => s.trim().toLowerCase()).filter(Boolean) };
    const comas = n => v(n).split(',').map(s => s.trim()).filter(Boolean);
    const campos = { conf: comas('conf'), sin: comas('sin') };
    try {
      let w;
      if (f.dataset.id) {
        w = Store.palabra(f.dataset.id);
        const nuevoNombre = v('p').trim();
        if (Util.clave(nuevoNombre) !== w.id) {
          if (Store.buscar(nuevoNombre)) throw new Error('«' + nuevoNombre + '» ya está en tu lista');
          const viejo = w.id; Store.renombrarEnlaces(w.p, nuevoNombre); Store.borrar(viejo);
          w = Store.anadir(nuevoNombre, Object.assign({}, w, { id: Util.clave(nuevoNombre), p: nuevoNombre }));
        }
        Object.assign(w, datos);
        /* Los que has quitado del campo se quitan también en la otra palabra */
        ['conf', 'sin'].forEach(c => w[c].slice().forEach(t => { if (!campos[c].some(x => Store.mismo(x, t))) Store.desenlazar(w, c, t); }));
      } else {
        w = Store.anadir(v('p'), datos);
      }
      Store.enlazar(w, 'conf', campos.conf); Store.enlazar(w, 'sin', campos.sin);
      Store.toca(w); Store.guardar();
      cerrarHoja(); aviso(f.dataset.id ? 'Guardada' : 'Apuntada: ' + w.p); refrescar();
    } catch (e) { aviso(e.message, true); }
  }

  function anadirFrase(id) {
    const w = Store.palabra(id); if (!w) return;
    const cont = document.querySelector(`[data-frase="${CSS.escape(id)}"]`);
    const caja = document.createElement('div'); caja.className = 'caja-frase';
    caja.innerHTML = `<textarea rows="2" placeholder="Escribe una frase tuya con «${E(Ejercicios.partes(w)[0])}»…"></textarea><button class="btn">Guardar frase</button>`;
    (cont ? cont.closest('.acciones-ficha') : document.body).after(caja);
    const ta = caja.querySelector('textarea'); ta.focus();
    caja.querySelector('button').onclick = () => {
      const t = ta.value.trim(); if (!t) return;
      w.frases.push({ t, f: Util.hoy() }); Store.toca(w); Store.guardar();
      caja.innerHTML = '<p class="nota">✍️ «' + E(t) + '» guardada.</p>';
    };
  }

  /* ════════ Pantalla de repaso ════════ */
  function abrirSesion() { $('#sesion').classList.add('abierta'); pintarPaso(); }

  function cabeceraSesion() {
    const S = Sesion.get();
    const pct = S.total ? Math.min(100, S.hechas / S.total * 100) : 0;
    return `<div class="ses-cab">
      <button class="cerrar" data-accion="salir-sesion" aria-label="Salir">✕</button>
      <div class="ses-barra"><span style="width:${pct}%"></span></div>
      <div class="ses-num">${S.hechas}/${S.total}</div></div>`;
  }

  function pintarPaso() {
    const S = Sesion.get();
    const a = Sesion.actual();
    if (!a) return finSesion();
    const { c, w } = a;
    const el = $('#sesion');
    const etiquetaTipo = { tarjeta: c.repetida ? 'Otra vez' : (w.srs.ult ? '¿Qué significa?' : 'Palabra nueva · ¿la recuerdas?'), eleccion: '¿Qué palabra es?', hueco: 'Completa la frase', confusas: '¿Cuál de estas es?', escribir: 'Escribe la palabra' }[c.tipo];
    let cuerpo = '';

    if (c.tipo === 'tarjeta') {
      cuerpo = `<div class="pregunta"><div class="tipo">${etiquetaTipo}</div>
        <h2 class="palabra grande">${E(w.p)} ${etiquetaDificil(w)} ${botonVoz(w)}</h2><div class="cat">${E(w.cat)}</div></div>
        <div id="revelar" class="oculto">${fichaCompleta(w, { conCabecera: false })}</div>
        <div class="pie" id="pie"><button class="btn grande" data-accion="mostrar">Mostrar significado</button></div>`;
    } else if (c.tipo === 'escribir') {
      cuerpo = `<div class="pregunta"><div class="tipo">${etiquetaTipo}</div>
        <div class="cat">${E(w.cat)}</div>${listaDefs(w.def, w)}</div>
        <form id="form-escribir" class="escribir"><input id="resp" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" placeholder="Escribe aquí…"><button class="btn">Comprobar</button></form>
        <div id="revelar" class="oculto"></div><div class="pie" id="pie"></div>`;
      setTimeout(() => { const i = $('#resp'); if (i) i.focus(); }, 200);
    } else {
      let enunciado, opciones;
      if (c.tipo === 'hueco') {
        const ejs = w.ej.filter(e => /\{[^}]+\}/.test(e));
        if (!c.ejemplo) c.ejemplo = Util.azar(ejs);
        enunciado = `<p class="frase-hueco">${marcarEj(c.ejemplo, true)}</p>`;
      } else {
        enunciado = `<div class="cat">${E(w.cat)}</div>${listaDefs(w.def, w)}`;
      }
      if (!c.opciones) {
        const pref = c.tipo === 'confusas' ? Util.barajar(Store.confusas(w).map(o => o.id)) : [];
        c.opciones = Util.barajar([w].concat(Ejercicios.distractores(w, 3, pref))).map(o => o.id);
      }
      opciones = c.opciones.map(id => Store.palabra(id)).filter(Boolean);
      cuerpo = `<div class="pregunta"><div class="tipo">${etiquetaTipo}</div>${enunciado}</div>
        <div class="opciones">${opciones.map(o => `<button class="opcion" data-op="${E(o.id)}">${E(o.p)}</button>`).join('')}</div>
        <div id="revelar" class="oculto"></div><div class="pie" id="pie"></div>`;
    }
    el.innerHTML = cabeceraSesion() + '<div class="ses-cuerpo">' + cuerpo + '</div>';
  }

  /* «Ya la domino»: cuenta como acierto y la saca del repaso (se puede devolver desde su ficha) */
  const botonDominar = () => `<button class="btn-texto" data-accion="dominar-sesion">✓ Ya la domino: no me la vuelvas a preguntar</button>`;
  function dominarEnSesion() {
    const { c, w } = Sesion.actual();
    const q = c.q != null ? c.q : 2;
    w.dom = true; Store.toca(w);
    valorar(q);
    aviso('«' + w.p + '» fuera del repaso. Puedes devolverla desde su ficha.');
  }

  function botonesValorar(w) {
    return `<div class="valorar">
      <button class="v0" data-q="0">No la sabía<small>${SRS.vista(w, 0)}</small></button>
      <button class="v1" data-q="1">Me costó<small>${Sesion.get().modo === 'diario' ? SRS.vista(w, 1) : ''}</small></button>
      <button class="v2" data-q="2">La sabía<small>${Sesion.get().modo === 'diario' ? SRS.vista(w, 2) : ''}</small></button></div>`;
  }

  function mostrarRespuesta() {
    const { c, w } = Sesion.actual();
    $('#revelar').classList.remove('oculto');
    $('#pie').innerHTML = c.repetida
      ? `<div class="valorar"><button class="v0" data-q="0">Aún no</button><button class="v2" data-q="2">Ahora sí</button></div>`
      : botonesValorar(w) + botonDominar();
    $('#revelar').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  /* Tras elegir o escribir: enseña la ficha y el resultado */
  function resultado(q, textoExtra) {
    const { c, w } = Sesion.actual();
    c.q = q;
    $('#revelar').innerHTML = `<div class="resultado r${q}">${q === 2 ? '✓ ¡Correcto!' : q === 1 ? '≈ Casi' : '✗ Era «' + E(w.p) + '»'}${textoExtra ? '<small>' + textoExtra + '</small>' : ''}</div>` + fichaCompleta(w);
    $('#revelar').classList.remove('oculto');
    $('#pie').innerHTML = `<button class="btn grande" data-accion="seguir">Seguir</button>` + (q === 2 ? botonDominar() : '');
    $('#revelar').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function elegirOpcion(btn) {
    const { c, w } = Sesion.actual();
    if (c.q != null) return;
    const acierto = btn.dataset.op === w.id;
    document.querySelectorAll('.opcion').forEach(b => {
      b.disabled = true;
      if (b.dataset.op === w.id) b.classList.add('bien');
      else if (b === btn) b.classList.add('mal');
    });
    let extra = '';
    if (!acierto) { const o = Store.palabra(btn.dataset.op); if (o) extra = '«' + E(o.p) + '»: ' + E(o.def[0]); }
    resultado(acierto ? 2 : 0, extra);
  }

  function comprobarEscrito(e) {
    e.preventDefault();
    const { c, w } = Sesion.actual();
    if (c.q != null) return;
    const txt = $('#resp').value;
    const q = Ejercicios.comprobarEscrito(w, txt);
    $('#resp').disabled = true;
    resultado(q, q === 1 ? 'Ojo con las tildes: se escribe «' + E(w.p) + '»' : q === 0 && txt.trim() ? 'Escribiste «' + E(txt.trim()) + '»' : '');
  }

  function valorar(q) {
    Sesion.responder(q);
    pintarPaso();
  }

  function finSesion() {
    const S = Sesion.terminar();
    const falladas = (S ? S.falladas : []).map(Store.palabra).filter(Boolean);
    $('#sesion').innerHTML = `<div class="ses-cuerpo fin">
      <h2>${S && S.mal === 0 ? '¡Perfecto!' : '¡Hecho!'}</h2>
      <p class="cifras-fin"><b>${S ? S.ok : 0}</b> bien · <b>${S ? S.mal : 0}</b> a repasar</p>
      ${falladas.length ? '<div class="mini">Te costaron:</div><ul class="lista corta">' + falladas.map(w => `<li data-abrir="${E(w.id)}"><span class="p">${E(w.p)}</span><div class="d">${E(w.def[0])}</div></li>`).join('') + '</ul>' : ''}
      <button class="btn grande" data-accion="cerrar-sesion">Terminar</button>
    </div>`;
  }

  function cerrarSesion() {
    $('#sesion').classList.remove('abierta'); $('#sesion').innerHTML = '';
    refrescar();
    if (Nube.hayClientId() && Nube.estado().conectado) sincronizar();
  }

  /* ════════ Aviso diario en Google Calendar ════════ */
  function pintarAviso() { const el = $('#aviso-cuerpo'); if (el) el.innerHTML = Agenda.html(); }
  function aplicarAviso() {
    const c = Agenda.conf();
    aviso(c.activo ? 'Poniendo el aviso en tu calendario…' : 'Quitando el aviso del calendario…');
    return Agenda.aplicar().then(r => {
      pintarAviso();
      if (r.estado === 'ok') aviso(c.activo ? 'Aviso diario a las ' + c.hora + ' en tu Google Calendar' : 'Aviso quitado del calendario');
      else if (r.estado === 'error') aviso(r.error.length > 90 ? 'No se ha podido: mira el motivo en Ajustes' : r.error, true);
    });
  }

  /* ════════ Dictar la palabra ════════ */
  const Reconocedor = window.SpeechRecognition || window.webkitSpeechRecognition;
  let escuchando = null;
  function dictar(btn) {
    if (!Reconocedor) return;
    if (escuchando) { escuchando.stop(); return; }
    const input = $('#form-palabra [name=p]');
    const r = new Reconocedor();
    r.lang = 'es-ES'; r.interimResults = false; r.maxAlternatives = 1;
    r.onresult = e => {
      const t = String(e.results[0][0].transcript || '').trim().replace(/[.,;:!?¡¿]+$/, '');
      input.value = t.charAt(0).toLowerCase() + t.slice(1);
    };
    r.onerror = e => aviso(e.error === 'not-allowed' || e.error === 'service-not-allowed'
      ? 'El móvil no deja usar el micrófono. Dale permiso al navegador en los ajustes del móvil.'
      : e.error === 'no-speech' ? 'No te he oído. Vuelve a pulsar el micrófono.' : 'No se ha podido dictar: ' + e.error, true);
    r.onend = () => { escuchando = null; btn.classList.remove('escuchando'); };
    try { r.start(); escuchando = r; btn.classList.add('escuchando'); }
    catch (e) { aviso('No se ha podido abrir el micrófono', true); }
  }

  /* ════════ Abrir desde el icono o desde «Compartir» ════════ */
  function textoCompartido(t) {
    t = String(t || '').replace(/https?:\/\/\S+/g, ' ').replace(/\s+/g, ' ').trim();
    const limpiar = x => x.replace(/^[\s«»"“”'‘’.,;:!?¡¿()\[\]—–-]+|[\s«»"“”'‘’.,;:!?¡¿()\[\]—–-]+$/g, '');
    t = limpiar(t);
    if (!t) return '';
    const palabras = t.split(' ');
    /* Una selección corta («a bocajarro») se apunta entera; de un texto largo, la primera palabra */
    const p = palabras.length <= 3 ? t : limpiar(palabras[0]);
    return p.charAt(0).toLowerCase() + p.slice(1);
  }
  function abrirDesdeURL() {
    const q = new URLSearchParams(location.search);
    const compartido = [q.get('compartido'), q.get('titulo')].filter(Boolean).join(' ');
    if (!q.has('apuntar') && !compartido) return;
    history.replaceState(null, '', location.pathname);
    if (compartido) {
      const p = textoCompartido(compartido);
      const ya = p && Store.buscar(p);
      if (ya) { abrirFicha(ya.id); return aviso('«' + ya.p + '» ya está en tu lista'); }
      const entero = compartido.replace(/https?:\/\/\S+/g, '').replace(/\s+/g, ' ').trim();
      const nota = entero && Util.clave(entero) !== Util.clave(p) ? 'Leída en: «' + (entero.length > 140 ? entero.slice(0, 140) + '…' : entero) + '»' : '';
      return formulario(null, { p, nota });
    }
    formulario(null);
  }

  /* ════════ Copiar pendientes ════════ */
  function copiarPendientes() {
    const pend = Store.lista().filter(w => !Store.tieneFicha(w));
    if (!pend.length) return aviso('No hay palabras pendientes');
    const texto = 'Fichas para mi app de vocabulario: prepárame el archivo de importación de ' + (pend.length === 1 ? 'esta palabra' : 'estas ' + pend.length + ' palabras') + '.\n\n' +
      pend.map(w => '- ' + w.p + (w.enf ? ' (?)' : '') + (w.nota ? ' — ' + w.nota : '')).join('\n');
    copiar(texto).then(ok => aviso(ok ? (pend.length === 1 ? 'Copiada 1 palabra. Pégala' : 'Copiadas ' + pend.length + ' palabras. Pégalas') + ' en el chat con Claude.' : 'No se ha podido copiar', !ok));
  }
  function copiarFrases() {
    const ws = Store.lista().filter(w => w.frases.length);
    if (!ws.length) return aviso('Aún no has escrito ninguna frase. Hazlo con «✍️ Mi frase» en cualquier ficha.', true);
    const n = ws.reduce((s, w) => s + w.frases.length, 0);
    const texto = 'Revísame estas frases que he escrito para practicar mi vocabulario: dime si uso bien cada palabra y corrígeme lo que no esté bien.\n\n' +
      ws.map(w => '- ' + w.p + ': ' + w.frases.map(f => '«' + f.t + '»').join(' / ')).join('\n');
    copiar(texto).then(ok => aviso(ok ? 'Copiadas ' + Util.plural(n, 'frase', 'frases') + '. Pégalas en el chat con Claude.' : 'No se ha podido copiar', !ok));
  }
  function copiar(t) {
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(t).then(() => true).catch(() => copiarViejo(t));
    return Promise.resolve(copiarViejo(t));
  }
  function copiarViejo(t) {
    const ta = document.createElement('textarea'); ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (e) {}
    ta.remove(); return ok;
  }

  /* ════════ Importar / exportar ════════ */
  function importarTexto(t) {
    try {
      const r = Store.importar(t);
      aviso('Importadas: ' + Util.plural(r.actualizadas, 'ficha completada', 'fichas completadas') + (r.nuevas ? ' y ' + Util.plural(r.nuevas, 'palabra nueva', 'palabras nuevas') : ''));
      refrescar();
      if (Nube.hayClientId() && Nube.estado().conectado) sincronizar();
    } catch (e) { aviso(e.message, true); }
  }
  function exportar() {
    const blob = new Blob([JSON.stringify(Store.get(), null, 1)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
    a.download = 'vocabulario-copia-' + Util.hoy() + '.json'; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function leerArchivo(input, hacer) {
    const f = input.files && input.files[0]; if (!f) return;
    const r = new FileReader(); r.onload = () => { hacer(String(r.result)); input.value = ''; }; r.readAsText(f);
  }

  /* ════════ Navegación y eventos ════════ */
  function refrescar() {
    document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === pestana));
    if (pestana === 'hoy') pintarHoy();
    else if (pestana === 'palabras') pintarPalabras();
    else pintarAjustes();
    pintarNube();
  }

  function empezarLibre(tipo) {
    const fichas = Ejercicios.conFicha();
    let ok = false;
    if (tipo === 'dificiles') ok = Sesion.empezarLibre(fichas.filter(w => w.enf), 'Difíciles');
    else if (tipo === 'confusas') ok = Sesion.empezarLibre(fichas.filter(w => Store.confusas(w).length), 'Se confunden', 'confusas');
    else if (tipo === 'falladas') ok = Sesion.empezarLibre(fichas.filter(w => w.srs.mal > 0).sort((a, b) => b.srs.mal - a.srs.mal).slice(0, 40), 'Más falladas');
    else ok = Sesion.empezarLibre(fichas, 'Al azar');
    if (ok) abrirSesion(); else aviso(tipo === 'falladas' ? 'Aún no has fallado ninguna. ¡Bien!' : 'No hay palabras para practicar', true);
  }

  function clic(e) {
    const t = e.target.closest('[data-accion],[data-tab],[data-abrir],[data-filtro],[data-op],[data-q],[data-paso],[data-frase],[data-dificil],[data-editar],[data-borrar],[data-hablar],[data-dominar]');
    if (!t) { if (e.target.id === 'hoja') cerrarHoja(); return; }
    const d = t.dataset;
    if (d.tab) { pestana = d.tab; window.scrollTo(0, 0); return refrescar(); }
    if (d.abrir) { e.preventDefault(); return abrirFicha(d.abrir); }
    if (d.filtro) { filtro = d.filtro; return pintarPalabras(); }
    if (d.op) return elegirOpcion(t);
    if (d.q != null) return valorar(Number(d.q));
    if (d.frase) return anadirFrase(d.frase);
    if (d.dificil) { const w = Store.palabra(d.dificil); w.enf = !w.enf; Store.toca(w); Store.guardar(); abrirFicha(w.id); return refrescar(); }
    if (d.editar) return formulario(Store.palabra(d.editar));
    if (d.hablar) { e.preventDefault(); return hablar(d.hablar); }
    if (d.dominar) {
      const w = Store.palabra(d.dominar); w.dom = !w.dom;
      if (!w.dom && w.srs.ult) w.srs.prox = Util.sumarDias(Util.hoy(), 1);
      Store.toca(w); Store.guardar(); abrirFicha(w.id); refrescar();
      return aviso(w.dom ? 'Fuera del repaso: cuenta como asentada' : 'De vuelta al repaso (mañana)');
    }
    if (d.borrar) { const w = Store.palabra(d.borrar); if (confirm('¿Borrar «' + w.p + '» y todo su progreso?')) { Store.borrar(w.id); cerrarHoja(); refrescar(); aviso('Borrada'); } return; }
    if (d.paso) { const a = Store.ajustes(); a.nuevasDia = Math.max(0, Math.min(50, a.nuevasDia + Number(d.paso))); a.mod = Date.now(); Store.guardar(); $('#nuevas-dia').textContent = a.nuevasDia; return; }
    switch (d.accion) {
      case 'empezar': if (Sesion.empezarDiario()) abrirSesion(); break;
      case 'libre-todas': empezarLibre('todas'); break;
      case 'libre-dificiles': empezarLibre('dificiles'); break;
      case 'libre-confusas': empezarLibre('confusas'); break;
      case 'libre-falladas': empezarLibre('falladas'); break;
      case 'mostrar': mostrarRespuesta(); break;
      case 'dominar-sesion': dominarEnSesion(); break;
      case 'seguir': { const { c } = Sesion.actual(); valorar(c.q); break; }
      case 'salir-sesion': if (Sesion.get() && Sesion.get().hechas && !confirm('¿Salir del repaso? Lo que llevas hecho ya está guardado.')) break; Sesion.terminar(); cerrarSesion(); break;
      case 'cerrar-sesion': cerrarSesion(); break;
      case 'copiar-pendientes': copiarPendientes(); break;
      case 'copiar-frases': copiarFrases(); break;
      case 'aviso-reintentar': aplicarAviso(); break;
      case 'dictar': dictar(t); break;
      case 'anadir': formulario(null); break;
      case 'cerrar-hoja': cerrarHoja(); break;
      case 'sincronizar': sincronizar(); break;
      case 'desconectar': Nube.desconectar(); break;
      case 'pegar-import': $('#txt-import').hidden = false; $('#btn-import').hidden = false; $('#txt-import').focus(); break;
      case 'importar-texto': importarTexto($('#txt-import').value); break;
      case 'exportar': exportar(); break;
    }
  }

  function iniciar() {
    document.addEventListener('click', clic);
    document.addEventListener('submit', e => {
      if (e.target.id === 'form-palabra') { e.preventDefault(); guardarFormulario(e.target); }
      if (e.target.id === 'form-escribir') comprobarEscrito(e);
    });
    document.addEventListener('input', e => { if (e.target.id === 'buscar') { busqueda = e.target.value; pintarLista(); } });
    document.addEventListener('change', e => {
      if (e.target.id === 'sel-etq') { etiqueta = e.target.value; pintarLista(); }
      if (e.target.dataset.tipo) { const a = Store.ajustes(); a.tipos[e.target.dataset.tipo] = e.target.checked; a.mod = Date.now(); Store.guardar(); }
      if (e.target.id === 'arch-import') leerArchivo(e.target, importarTexto);
      if (e.target.id === 'aviso-on') { const c = Agenda.conf(); c.activo = e.target.checked; Store.ajustes().mod = Date.now(); Store.guardar(); pintarAviso(); aplicarAviso(); }
      if (e.target.id === 'aviso-hora' && e.target.value) { const c = Agenda.conf(); c.hora = e.target.value; Store.ajustes().mod = Date.now(); Store.guardar(); if (c.activo) aplicarAviso(); }
      if (e.target.id === 'arch-restaurar') leerArchivo(e.target, t => {
        try {
          const j = JSON.parse(t);
          if (!j.palabras || !j.ajustes) throw new Error('Este archivo no es una copia de seguridad de la app.');
          if (!confirm('Esto sustituye TODO lo que hay en la app por la copia (' + Object.keys(j.palabras).length + ' palabras). ¿Seguir?')) return;
          Store.reemplazar(j); refrescar(); aviso('Copia restaurada');
        } catch (err) { aviso(err.message, true); }
      });
    });
    $('#btn-nube').addEventListener('click', () => { if (Nube.hayClientId()) sincronizar(); else { pestana = 'ajustes'; refrescar(); } });
    window.addEventListener('online', () => pintarNube());
    refrescar();
    abrirDesdeURL();
  }

  return { iniciar, refrescar, pintarNube, aviso };
})();
