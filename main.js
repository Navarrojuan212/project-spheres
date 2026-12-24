/* Project Spheres: el grafo clasico de Obsidian (puntos, lineas finas, nombres) en 3D,
   con cada proyecto (carpeta raiz) en su propio espacio. No usa red ni modifica notas. */
'use strict';
const { Plugin, ItemView, moment, Platform } = require('obsidian');
const VISTA = 'project-spheres';
const SEPARACION = 1.1; // hueco entre proyectos, en veces su radio medio
const LARGO = 62; // largo de un enlace
/* Textos: espanol si Obsidian esta en espanol; ingles en los demas idiomas. */
const TEXTOS = {
  es: { vista: 'Grafo 3D', abrir: 'Abrir', proyecto: 'Proyecto', todos: 'Todos los proyectos' },
  en: { vista: '3D graph', abrir: 'Open', proyecto: 'Project', todos: 'All projects' },
};
const tx = k => TEXTOS[moment && moment.locale().startsWith('es') ? 'es' : 'en'][k];
const LEYENDAS = ['_Colores.md', '_Colors.md']; // nota de cada proyecto con el significado de los colores
const AUREO = Math.PI * (3 - Math.sqrt(5));

/* ---------- reparto en el espacio ---------- */
function direccion(i, n) {
  const y = n === 1 ? 0 : 1 - (2 * (i + 0.5)) / n, r = Math.sqrt(1 - y * y), a = i * AUREO;
  return [Math.cos(a) * r, y, Math.sin(a) * r];
}
/* Junta los proyectos hacia el centro sin que se toquen. */
function empaquetar(lista, hueco, aplanar) {
  const total = lista.reduce((s, e) => s + e.r, 0);
  lista.forEach((e, i) => { const d = direccion(i, lista.length); e.p = [d[0] * total, d[1] * total * aplanar, d[2] * total]; });
  for (let k = 0; k < 900; k++) {
    if (k < 700) for (const e of lista) { e.p[0] *= 0.985; e.p[1] *= 0.985 * (0.9 + 0.1 * aplanar); e.p[2] *= 0.985; }
    for (let i = 0; i < lista.length; i++) for (let j = i + 1; j < lista.length; j++) {
      const a = lista[i].p, b = lista[j].p; let x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], d = Math.sqrt(x * x + y * y + z * z);
      if (d < 1e-3) { [x, y, z] = direccion(j, lista.length); d = 1; }
      const falta = lista[i].r + lista[j].r + hueco - d; if (falta <= 0) continue;
      const f = falta / 2 / d; a[0] -= x * f; a[1] -= y * f; a[2] -= z * f; b[0] += x * f; b[1] += y * f; b[2] += z * f;
    }
  }
}
/* Centra el conjunto en su esfera envolvente y devuelve su radio. */
function envolver(lista, vueltas = 400) {
  const c = [0, 0, 0];
  for (let k = 0; k < vueltas; k++) {
    let lejos = null, r = -1;
    for (const e of lista) { const x = e.p[0] - c[0], y = e.p[1] - c[1], z = e.p[2] - c[2], d = Math.sqrt(x * x + y * y + z * z) + e.r; if (d > r) { r = d; lejos = e; } }
    for (let i = 0; i < 3; i++) c[i] += (lejos.p[i] - c[i]) / (k + 2);
  }
  for (const e of lista) for (let i = 0; i < 3; i++) e.p[i] -= c[i];
  return lista.reduce((m, e) => Math.max(m, Math.hypot(e.p[0], e.p[1], e.p[2]) + e.r), 0);
}
/* Pasa las notas de un proyecto a listas planas; n.p sigue siendo la posicion de cada nota. */
function aplanar(g) {
  const n = g.notas.length; g.P = new Float32Array(3 * n); g.V = new Float32Array(3 * n); g.E = new Int32Array(2 * g.enlaces.length);
  g.notas.forEach((x, i) => { g.P.set(x.p, 3 * i); x.p = g.P.subarray(3 * i, 3 * i + 3); x.i = i; });
  g.enlaces.forEach(([a, b], k) => { g.E[2 * k] = a.i; g.E[2 * k + 1] = b.i; });
}
const LEJOS = 180; // mas alla de esta distancia dos notas ya no se empujan
/* Un paso de fisica dentro de un proyecto: se repelen, los enlaces tiran, el centro atrae.
   Las notas se reparten en casillas y cada una solo mira las casillas vecinas. */
function paso(g, alfa) {
  const { P, V, E, notas } = g, n = notas.length, min = [1e9, 1e9, 1e9], max = [-1e9, -1e9, -1e9];
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) { const v = P[3 * i + c]; if (v < min[c]) min[c] = v; if (v > max[c]) max[c] = v; }
  let lado = LEJOS; const dim = () => min.map((m, c) => Math.floor((max[c] - m) / lado) + 1); let D = dim();
  while (D[0] * D[1] * D[2] > 60000) { lado *= 1.5; D = dim(); }
  const nx = D[0], nxy = D[0] * D[1], total = nxy * D[2], ini = new Int32Array(total + 1), casilla = new Int32Array(n);
  for (let i = 0; i < n; i++) { const k = Math.floor((P[3 * i] - min[0]) / lado) + nx * Math.floor((P[3 * i + 1] - min[1]) / lado) + nxy * Math.floor((P[3 * i + 2] - min[2]) / lado); casilla[i] = k; ini[k + 1]++; }
  for (let k = 0; k < total; k++) ini[k + 1] += ini[k];
  const pos = ini.slice(0, total), orden = new Int32Array(n), Q = new Float32Array(3 * n), W = new Float32Array(3 * n);
  for (let i = 0; i < n; i++) { const o = pos[casilla[i]]++; orden[o] = i; Q[3 * o] = P[3 * i]; Q[3 * o + 1] = P[3 * i + 1]; Q[3 * o + 2] = P[3 * i + 2]; }
  const fuerza = 52000 * alfa, tope = LEJOS * LEJOS;
  const empujar = (a, desde, hasta) => {
    const ax = Q[a], ay = Q[a + 1], az = Q[a + 2]; let vx = 0, vy = 0, vz = 0;
    for (let b = desde; b < hasta; b += 3) {
      const x = Q[b] - ax, y = Q[b + 1] - ay, z = Q[b + 2] - az; let d2 = x * x + y * y + z * z; if (d2 > tope) continue;
      if (d2 < 60) d2 = 60; const f = fuerza / (d2 * Math.sqrt(d2));
      vx -= x * f; vy -= y * f; vz -= z * f; W[b] += x * f; W[b + 1] += y * f; W[b + 2] += z * f;
    }
    W[a] += vx; W[a + 1] += vy; W[a + 2] += vz;
  };
  for (let cz = 0, k = 0; cz < D[2]; cz++) for (let cy = 0; cy < D[1]; cy++) for (let cx = 0; cx < nx; cx++, k++) {
    const a0 = 3 * ini[k], a1 = 3 * ini[k + 1]; if (a0 === a1) continue;
    for (let a = a0; a < a1; a += 3) empujar(a, a + 3, a1);
    for (let q = 14; q < 27; q++) { // las 13 casillas vecinas que van despues
      const x = cx + (q % 3) - 1, y = cy + (Math.floor(q / 3) % 3) - 1, z = cz + Math.floor(q / 9) - 1;
      if (x < 0 || y < 0 || x >= nx || y >= D[1] || z >= D[2]) continue;
      const v = x + nx * y + nxy * z, b0 = 3 * ini[v], b1 = 3 * ini[v + 1];
      if (b0 < b1) for (let a = a0; a < a1; a += 3) empujar(a, b0, b1);
    }
  }
  for (let o = 0; o < n; o++) { const i = 3 * orden[o]; for (let c = 0; c < 3; c++) V[i + c] += W[3 * o + c] - P[i + c] * 0.035 * alfa; }
  for (let k = 0; k < E.length; k += 2) {
    const a = 3 * E[k], b = 3 * E[k + 1], ga = notas[E[k]].gl, gb = notas[E[k + 1]].gl, x = P[b] - P[a], y = P[b + 1] - P[a + 1], z = P[b + 2] - P[a + 2], d = Math.sqrt(x * x + y * y + z * z) || 1;
    const f = ((d - LARGO) / d) * alfa * 0.55 / Math.min(ga, gb), s = f * gb / (ga + gb), u = f - s;
    V[a] += x * s; V[a + 1] += y * s; V[a + 2] += z * s; V[b] -= x * u; V[b + 1] -= y * u; V[b + 2] -= z * u;
  }
  for (let i = 0; i < n; i++) { const quieta = notas[i].fija; for (let c = 3 * i; c < 3 * i + 3; c++) { V[c] *= 0.6; if (!quieta) P[c] += Math.max(-25, Math.min(25, V[c])); } }
}
/* Separa las notas por proyecto y les da una posicion inicial: la guardada o una provisional.
   g.k de g.pasos dice cuanto falta por acomodar. */
function agrupar(notas, enlaces, esfuerzo = 1, guardado = null) {
  const raices = new Map();
  for (const n of notas) {
    const i = n.id.indexOf('/'), raiz = n.raiz || (i > 0 && !n.falta ? n.id.slice(0, i) : '');
    if (!raices.has(raiz)) raices.set(raiz, { nombre: raiz, notas: [], enlaces: [] });
    n.grupo = raices.get(raiz); n.grupo.notas.push(n); n.gl = 0; n.p = null;
  }
  for (const e of enlaces) if (e[0].grupo && e[0].grupo === e[1].grupo) { e[0].grupo.enlaces.push(e); e[0].gl++; e[1].gl++; }
  const grupos = [...raices.values()].sort((a, b) => b.notas.length - a.notas.length);
  for (const g of grupos) {
    const n = g.notas.length, R = 30 * Math.cbrt(n); let nuevas = 0;
    if (guardado) for (const x of g.notas) x.p = guardado.p[resumen(x.id)] || null;
    g.notas.forEach((x, i) => {
      if (x.p) return;
      nuevas++; const d = direccion(i, n), v = guardado && x.vecinos && [...x.vecinos].find(y => y.grupo === g && y.p); // junto a una vecina ya colocada
      x.p = v ? [0, 1, 2].map(c => v.p[c] + d[c] * LARGO) : d.map(c => c * R * Math.cbrt((i + 1) / n));
    });
    g.pasos = Math.round(Math.max(80, Math.min(320, 250000 / n)) * esfuerzo);
    g.k = nuevas > n * 0.3 ? 0 : nuevas || !guardado || guardado.g[resumen(g.nombre)] !== g.enlaces.length ? Math.round(g.pasos * 0.75) : g.pasos;
    aplanar(g);
  }
  return grupos;
}
/* Mide cada proyecto y calcula donde va, sin que se toquen. */
function colocar(grupos) {
  if (!grupos.length) return;
  for (const g of grupos) g.r = envolver(g.notas, g.notas.length > 500 ? 60 : 400) + 8;
  const l = grupos.map(g => ({ r: g.r, p: [0, 0, 0] }));
  empaquetar(l, (l.reduce((s, g) => s + g.r, 0) / l.length) * SEPARACION, 0.15); envolver(l);
  grupos.forEach((g, i) => { g.destino = l[i].p; if (!g.p) g.p = [...l[i].p]; });
}
/* Texto a numero corto, para guardar posiciones sin nombres de notas. */
function resumen(s) { let a = 5381, b = 52711; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = (a * 33) ^ c; b = (b * 31 + c) | 0; } return (a >>> 0).toString(36) + (b >>> 0).toString(36); }

/* ---------- color ---------- */
const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
const mezcla = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));

/* Lee las reglas de color del grafo 2D: path:, file:, tag:, [propiedad:valor], OR y parentesis. */
function compilarRegla(texto) {
  const t = texto.match(/\(|\)|\[[^\]]+\]|\w+:"[^"]*"|\w+:[^\s()]+|"[^"]*"|[^\s()]+/g) || [];
  let i = 0;
  const atomo = () => {
    const s = t[i++];
    if (s === '(') { const e = o(); i++; return e; }
    if (s[0] === '[') {
      const [k, v] = s.slice(1, -1).split(':').map(x => x.trim().replace(/^"|"$/g, '').toLowerCase());
      return n => { const p = n.props && n.props[k]; return p != null && (!v || String(p).toLowerCase().includes(v)); };
    }
    const m = s.match(/^(\w+):"?([^"]*)"?$/), v = (m ? m[2] : s.replace(/"/g, '')).toLowerCase();
    if (m && m[1] === 'tag') { const g = v.replace(/^#/, ''); return n => (n.etiquetas || []).some(e => e === g || e.startsWith(g + '/')); }
    if (m && m[1] === 'file') return n => n.nombre.toLowerCase().includes(v);
    if (m && m[1] !== 'path') return () => false;
    return n => n.id.toLowerCase().includes(v);
  };
  const y = () => { const l = []; while (i < t.length && t[i] !== ')' && t[i] !== 'OR') l.push(atomo()); return n => l.length > 0 && l.every(f => f(n)); };
  function o() { const l = [y()]; while (t[i] === 'OR') { i++; l.push(y()); } return n => l.some(f => f(n)); }
  return o();
}
function colorear(notas, reglas) {
  const rs = (reglas || []).map(r => { try { const v = r.color.rgb; return { f: compilarRegla(r.query), c: [(v >> 16) & 255, (v >> 8) & 255, v & 255] }; } catch (e) { return null; } }).filter(Boolean);
  for (const n of notas) { const r = !n.falta && rs.find(x => x.f(n)); n.rgb = r ? r.c : null; }
}

/* ---------- dibujo ---------- */
class Grafo {
  constructor(caja, acciones, movil = false) {
    this.caja = caja; this.acciones = acciones; this.movil = movil;
    this.lienzo = document.createElement('canvas'); this.lienzo.dataset.ignoreSwipe = 'true'; /* que Obsidian no abra sus paneles al girar */ caja.appendChild(this.lienzo); this.ctx = this.lienzo.getContext('2d');
    this.sonda = document.createElement('span'); this.sonda.style.display = 'none'; caja.appendChild(this.sonda);
    this.cam = { giro: 0.5, alto: 0.8, dist: 1200, c: [0, 0, 0] }; this.meta = { giro: 0.5, alto: 0.8, dist: 1200, c: [0, 0, 0] };
    this.notas = []; this.grupos = []; this.enlaces = []; this.ajustes = {}; this.brote = 0; this.luz = 0;
    this.quieto = matchMedia('(prefers-reduced-motion: reduce)').matches; this.ultimoGesto = -1e9;
    this.eventos(); this.tactil(); this.medir();
    this.obs = new ResizeObserver(() => { this.medir(); this.encuadrar(!this.tocado); }); this.obs.observe(caja);
    const ciclo = ms => { this.raf = requestAnimationFrame(ciclo); this.cuadro(ms); };
    this.raf = requestAnimationFrame(ciclo);
  }
  destruir() { cancelAnimationFrame(this.raf); this.obs.disconnect(); this.caja.replaceChildren(); }
  despertar() { this.ultimoGesto = performance.now(); }
  medir() {
    const r = this.caja.getBoundingClientRect(); this.w = r.width; this.h = r.height; this.dpr = Math.min(2, devicePixelRatio || 1);
    this.despertar(); this.lienzo.width = Math.max(1, this.w * this.dpr); this.lienzo.height = Math.max(1, this.h * this.dpr);
  }
  /* ajustes: el graph.json del grafo clasico (colores, tamano de punto y de linea, huerfanas) */
  pendiente() { return this.grupos.some(g => g.k < g.pasos); }
  /* Acomoda los proyectos durante ms milisegundos como mucho (un paso al menos). */
  avanzar(ms) {
    const t0 = performance.now();
    do {
      const g = this.grupos.reduce((a, b) => (b.k < b.pasos && (!a || b.k / b.pasos < a.k / a.pasos) ? b : a), null); if (!g) return;
      paso(g, Math.pow(0.01, g.k / g.pasos)); g.k++;
    } while (performance.now() - t0 < ms);
  }
  /* Posiciones para no recalcular la proxima vez. */
  posiciones() {
    const s = { p: {}, g: {} };
    for (const g of this.grupos) { s.g[resumen(g.nombre)] = g.enlaces.length; for (const n of g.notas) s.p[resumen(n.id)] = [Math.round(n.p[0]), Math.round(n.p[1]), Math.round(n.p[2])]; }
    return s;
  }
  datos(notas, pares, ajustes, guardado) {
    this.ajustes = ajustes || {}; const idx = new Map(notas.map(n => [n.id, n]));
    notas.forEach(n => { n.vecinos = new Set(); }); this.enlaces = []; const vistos = new Set();
    for (const [a, b] of pares) {
      const x = idx.get(a), y = idx.get(b); if (!x || !y || x === y) continue;
      const k = a < b ? a + '\n' + b : b + '\n' + a; if (vistos.has(k)) continue;
      vistos.add(k); x.vecinos.add(y); y.vecinos.add(x); this.enlaces.push([x, y]);
    }
    if (this.ajustes.showOrphans === false) notas = notas.filter(n => n.vecinos.size);
    const tam = this.ajustes.nodeSizeMultiplier || 1;
    notas.forEach(n => { n.r = Math.max(4, Math.min(1.5 * Math.sqrt(n.vecinos.size + 1), 15)) * tam; });
    this.notas = notas; this.grupos = agrupar(notas, this.enlaces, this.movil ? 0.6 : 1, guardado); colorear(notas, this.ajustes.colorGroups);
    this.sobre = this.ultimo = this.fijada = this.tomada = null; this.alfa = 0; this.despertar();
    this.avanzar(this.movil ? 60 : 250); colocar(this.grupos); this.colocadoMs = performance.now(); this.encuadrar(!this.tocado);
    if (guardado && !this.pendiente()) this.brote = 1; // ya estaba acomodado: se muestra entero
  }
  encuadrar(aplicar, suave) {
    if (!this.grupos.length || !this.w) return;
    this.foco = Math.min(this.w, this.h) * 1.2;
    const R = Math.max(...this.grupos.map(g => Math.hypot(...g.destino) + g.r));
    this.distTodo = Math.max(R * this.foco / (this.w * 0.5), R * 0.9 * this.foco / (this.h * 0.47));
    if (aplicar) { this.meta.dist = this.distTodo; this.meta.c = [0, 0, 0]; if (!suave) { this.cam.dist = this.distTodo; this.cam.c = [0, 0, 0]; } }
  }
  eventos() {
    const L = this.lienzo; let modo = null, x0 = 0, y0 = 0, movio = 0;
    L.addEventListener('contextmenu', e => e.preventDefault());
    L.addEventListener('pointerdown', e => {
      if (e.pointerType === 'touch') return;
      modo = e.button === 2 || e.shiftKey ? 'mover' : this.sobre ? 'nota' : 'girar'; x0 = e.clientX; y0 = e.clientY; movio = 0;
      this.tomada = modo === 'nota' ? this.sobre : null; try { L.setPointerCapture(e.pointerId); } catch (_) { /* sin captura */ }
    });
    L.addEventListener('pointermove', e => {
      if (e.pointerType === 'touch') return;
      const r = L.getBoundingClientRect(); this.raton = [e.clientX - r.left, e.clientY - r.top]; this.ultimoGesto = performance.now();
      if (!modo) return;
      const dx = e.clientX - x0, dy = e.clientY - y0; x0 = e.clientX; y0 = e.clientY; movio += Math.abs(dx) + Math.abs(dy);
      if (movio < 4) return;
      const lado = [this.cg, 0, this.sg], arriba = [this.sa * this.sg, this.ca, -this.sa * this.cg];
      if (modo === 'girar') { this.tocado = true; this.meta.giro += dx * 0.006; this.meta.alto = Math.max(-1.5, Math.min(1.5, this.meta.alto + dy * 0.006)); }
      else if (modo === 'nota') { // la nota sigue al raton y sus vecinas reaccionan, como en el clasico
        const n = this.tomada, k = 1 / n.q.s; n.fija = true; this.alfa = 0.35;
        for (let c = 0; c < 3; c++) n.p[c] += dx * k * lado[c] - dy * k * arriba[c];
      } else { this.tocado = true; const k = this.cam.dist / this.foco; for (let c = 0; c < 3; c++) this.meta.c[c] -= dx * k * lado[c] - dy * k * arriba[c]; }
    });
    const fin = e => {
      if (e.pointerType === 'touch') return;
      if (this.tomada) { this.tomada.fija = false; if (movio < 4 && e.type === 'pointerup') this.acciones.abrir(this.tomada, e.ctrlKey || e.metaKey); }
      modo = null; this.tomada = null;
    };
    L.addEventListener('pointerup', fin); L.addEventListener('pointercancel', fin);
    L.addEventListener('pointerleave', () => { if (!modo) this.raton = null; });
    L.addEventListener('dblclick', () => { if (!this.sobre) { this.tocado = false; this.meta.dist = this.distTodo; this.meta.c = [0, 0, 0]; } });
    L.addEventListener('wheel', e => {
      e.preventDefault(); this.acercar(Math.exp(e.deltaY * 0.0012), this.raton);
    }, { passive: false });
  }
  /* factor < 1 acerca hacia el punto p de la pantalla; > 1 aleja. */
  acercar(factor, p) {
    this.tocado = true; this.despertar();
    const antes = this.meta.dist, d = this.meta.dist = Math.max(80, Math.min(this.distTodo * 3, antes * factor));
    if (p && d < antes) this.mover(-(p[0] - this.w / 2), -(p[1] - this.h / 2), (antes - d) / this.foco);
  }
  /* Desplaza la vista dx, dy pixeles; k = unidades por pixel. */
  mover(dx, dy, k = this.meta.dist / this.foco) {
    const lado = [this.cg, 0, this.sg], arriba = [this.sa * this.sg, this.ca, -this.sa * this.cg];
    for (let c = 0; c < 3; c++) this.meta.c[c] -= dx * k * lado[c] - dy * k * arriba[c];
  }
  /* Dedos: uno gira, dos acercan y desplazan; tocar una nota la resalta y tocarla otra vez la abre. */
  tactil() {
    const L = this.lienzo, dedos = new Map(); let movio = 0, varios = false, t0 = 0;
    const punto = e => { const r = L.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const par = () => { const [a, b] = [...dedos.values()]; return { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, d: Math.max(20, Math.hypot(a[0] - b[0], a[1] - b[1])) }; };
    L.addEventListener('pointerdown', e => {
      if (e.pointerType !== 'touch') return;
      if (!dedos.size) { movio = 0; varios = false; t0 = performance.now(); }
      dedos.set(e.pointerId, punto(e)); varios = varios || dedos.size > 1; this.raton = null; this.despertar();
      try { L.setPointerCapture(e.pointerId); } catch (_) { /* sin captura */ }
    });
    L.addEventListener('pointermove', e => {
      const v = dedos.get(e.pointerId); if (!v) return;
      const p = punto(e), dx = p[0] - v[0], dy = p[1] - v[1]; this.despertar();
      if (dedos.size === 2) {
        const a = par(); dedos.set(e.pointerId, p); const b = par();
        this.acercar(a.d / b.d, [b.x, b.y]); this.mover(b.x - a.x, b.y - a.y); return;
      }
      dedos.set(e.pointerId, p); movio += Math.hypot(dx, dy);
      if (varios || movio < 10) return; // temblor del dedo
      this.tocado = true; this.meta.giro += dx * 0.008; this.meta.alto = Math.max(-1.5, Math.min(1.5, this.meta.alto + dy * 0.008));
    });
    const fin = e => {
      if (!dedos.delete(e.pointerId) || dedos.size || varios || movio >= 10 || e.type !== 'pointerup' || performance.now() - t0 > 600) return;
      const n = this.notaEn(punto(e), 22);
      if (n && n === this.fijada) this.acciones.abrir(n, false); else this.fijada = n;
    };
    L.addEventListener('pointerup', fin); L.addEventListener('pointercancel', fin);
  }
  /* Nota mas cercana a p; con el dedo el margen es mayor y gana la mas proxima al toque. */
  notaEn(p, margen) {
    let mejor = null, d0 = 1e9;
    for (const n of this.notas) if (n.q && n.q.z > 10) { const d = Math.max(0, Math.hypot(n.q.x - p[0], n.q.y - p[1]) - n.pr); if (d < margen && d < d0) { d0 = d; mejor = n; } }
    return mejor;
  }
  leerTema() {
    const leer = (...vs) => {
      for (const v of vs) {
        this.sonda.style.color = ''; this.sonda.style.color = `var(${v}, rgba(1,2,3,0))`; const t = getComputedStyle(this.sonda).color, m = (t.match(/[\d.]+/g) || []).map(Number);
        if (m.length < 3 || (m.length === 4 && m[3] === 0)) continue; return (t.startsWith('color(') ? m.slice(0, 3).map(x => x * 255) : m.slice(0, 3)).map(Math.round);
      }
      return [128, 128, 128];
    };
    this.c = { fondo: leer('--background-primary'), punto: leer('--graph-node', '--text-muted'), falta: leer('--graph-node-unresolved', '--text-faint'), linea: leer('--graph-line', '--background-modifier-border'), texto: leer('--graph-text', '--text-normal'), foco: leer('--graph-node-focused', '--text-accent') };
    this.letra = getComputedStyle(this.caja).fontFamily || 'sans-serif';
  }
  cuadro(ms) {
    if (!this.caja.offsetParent || !this.grupos.length || !this.w) return;
    const falta = this.pendiente(), reposo = !falta && ms - this.ultimoGesto > 2500 && !(this.alfa > 0.005) && this.brote >= 1;
    if (reposo && this.antes && ms - this.antes < (this.movil ? 1000 : 30)) return; // en reposo, ~30 cuadros por segundo; en el celular uno, para cuidar la bateria
    const dt = Math.min(0.1, (ms - (this.antes || ms)) / 1000); this.antes = ms;
    if (!this.temaMs || ms - this.temaMs > 2000) { this.leerTema(); this.temaMs = ms; }
    if (falta) {
      this.avanzar(this.movil ? 14 : 10); const listo = !this.pendiente();
      if (listo || ms - this.colocadoMs > (this.movil ? 1200 : 500)) { colocar(this.grupos); this.colocadoMs = ms; this.encuadrar(!this.tocado, true); }
      if (listo) { this.despertar(); if (this.acciones.guardar) this.acciones.guardar(this.posiciones()); }
    }
    for (const g of this.grupos) if (g.destino) for (let i = 0; i < 3; i++) g.p[i] += (g.destino[i] - g.p[i]) * (1 - Math.exp(-dt * 5));
    this.brote = this.quieto ? 1 : Math.min(1, this.brote + dt / 1.1);
    if (reposo && !this.quieto && !this.sobre && !this.movil) this.meta.giro += dt * 0.03;
    if (this.alfa > 0.005) { for (const g of this.grupos) if (g.notas.length < (this.movil ? 900 : 2500) && (!this.tomada || this.tomada.grupo === g)) paso(g, this.alfa); if (!this.tomada) this.alfa *= 0.96; }
    const k = 1 - Math.exp(-dt * 9), c = this.cam, m = this.meta;
    c.giro += (m.giro - c.giro) * k; c.alto += (m.alto - c.alto) * k; c.dist += (m.dist - c.dist) * k;
    for (let i = 0; i < 3; i++) c.c[i] += (m.c[i] - c.c[i]) * k;
    this.cg = Math.cos(c.giro); this.sg = Math.sin(c.giro); this.ca = Math.cos(c.alto); this.sa = Math.sin(c.alto);
    this.moviendo = falta || this.brote < 1 || Math.abs(m.giro - c.giro) + Math.abs(m.alto - c.alto) > 0.002 || Math.abs(m.dist - c.dist) > c.dist * 0.002 || Math.hypot(m.c[0] - c.c[0], m.c[1] - c.c[1], m.c[2] - c.c[2]) > c.dist * 0.001;
    this.luz += ((this.sobre ? 1 : 0) - this.luz) * (1 - Math.exp(-dt * 14));
    this.dibujar();
  }
  dibujar() {
    const x = this.ctx, C = this.c, cam = this.cam, b = 1 - Math.pow(1 - this.brote, 3);
    x.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); x.fillStyle = rgba(C.fondo, 1); x.fillRect(0, 0, this.w, this.h);
    const minimo = this.notas.length > 3000 ? 0.8 : 1.6; // con miles de notas, puntos mas finos
    for (const n of this.notas) {
      const g = n.grupo.p, X0 = g[0] + n.p[0] * b - cam.c[0], Y0 = g[1] + n.p[1] * b - cam.c[1], Z0 = g[2] + n.p[2] * b - cam.c[2];
      const X = X0 * this.cg + Z0 * this.sg, Z = -X0 * this.sg + Z0 * this.cg, Y = Y0 * this.ca - Z * this.sa, z = Y0 * this.sa + Z * this.ca + cam.dist, s = this.foco / Math.max(z, 1);
      const q = n.q || (n.q = {}); q.x = this.w / 2 + X * s; q.y = this.h / 2 - Y * s; q.s = s; q.z = z; n.pr = Math.max(minimo, n.r * s);
      n.bruma = Math.max(0.4, Math.min(1, 1.25 - 0.85 * (z - cam.dist + this.distTodo * 0.35) / (this.distTodo * 0.9))); // lo lejano se apaga un poco
    }
    this.apuntar();
    const foco = this.sobre || (this.luz > 0.02 ? this.ultimo : null), L = foco ? this.luz : 0; if (this.sobre) this.ultimo = this.sobre;
    // lineas: por tramos de profundidad, para no trazar una a una
    const tramos = new Map(), vivas = [], grosor = this.ajustes.lineSizeMultiplier || 1;
    const salto = this.movil && this.moviendo ? Math.ceil(this.enlaces.length / 3000) : 1; let cuenta = 0; // en movimiento, el celular traza solo una parte
    for (const e of this.enlaces) {
      const [a, c] = e; if (salto > 1 && ++cuenta % salto && a !== foco && c !== foco) continue; if (!a.q || !c.q || a.q.z < 10 || c.q.z < 10) continue;
      if ((a.q.x < 0 && c.q.x < 0) || (a.q.y < 0 && c.q.y < 0) || (a.q.x > this.w && c.q.x > this.w) || (a.q.y > this.h && c.q.y > this.h)) continue; // fuera de la pantalla
      if (foco && (a === foco || c === foco)) { vivas.push(e); continue; }
      const k = Math.round((a.bruma + c.bruma) * 4); if (!tramos.has(k)) tramos.set(k, []); tramos.get(k).push(e);
    }
    const trazar = l => { x.beginPath(); for (const [a, c] of l) { x.moveTo(a.q.x, a.q.y); x.lineTo(c.q.x, c.q.y); } x.stroke(); };
    x.lineWidth = grosor;
    for (const [k, l] of tramos) { x.strokeStyle = rgba(C.linea, (k / 8) * (1 - 0.8 * L)); trazar(l); }
    if (vivas.length) { x.strokeStyle = rgba(mezcla(C.linea, C.foco, L), 1); x.lineWidth = grosor * (1 + 0.4 * L); trazar(vivas); }
    const muchas = this.notas.length > 3000, finos = new Map(); // con miles de notas, los puntos pequenos se pintan juntos por tono
    const visibles = this.notas.filter(n => n.q.z > 10 && n.q.x > -20 && n.q.x < this.w + 20 && n.q.y > -20 && n.q.y < this.h + 20), orden = muchas && this.moviendo ? visibles : visibles.sort((a, c) => c.q.z - a.q.z), tonos = new Map();
    for (const n of orden) {
      const viva = !foco || n === foco || foco.vecinos.has(n), base = n.falta ? C.falta : n.rgb || C.punto;
      const fuerza = Math.round((viva ? Math.max(n.bruma, L) : n.bruma * (1 - 0.8 * L)) * (n.falta ? 0.6 : 1) * 40) / 40, clave = n === foco ? '*' : base[0] * 65536 + base[1] * 256 + base[2] + fuerza;
      let tono = tonos.get(clave); if (!tono) { tono = rgba(mezcla(C.fondo, n === foco ? mezcla(base, C.foco, L) : base, fuerza), 1); tonos.set(clave, tono); }
      if (muchas && n.pr < 1.8) { let l = finos.get(tono); if (!l) finos.set(tono, l = []); l.push(n); continue; }
      x.fillStyle = tono; if (n.pr < 1.8) { x.fillRect(n.q.x - n.pr, n.q.y - n.pr, 2 * n.pr, 2 * n.pr); continue; }
      x.beginPath(); x.arc(n.q.x, n.q.y, n.pr, 0, 7); x.fill();
    }
    for (const [tono, l] of finos) { x.fillStyle = tono; x.beginPath(); for (const n of l) x.rect(n.q.x - n.pr, n.q.y - n.pr, 2 * n.pr, 2 * n.pr); x.fill(); }
    // nombres: debajo del punto; aparecen al acercarse, los mas enlazados antes
    x.textAlign = 'center'; x.textBaseline = 'top'; const puestos = [], fade = this.ajustes.textFadeMultiplier || 0;
    const poner = (n, al, forzar) => {
      const px = Math.max(11, Math.min(17, 11 + (n.q.s - 0.8) * 3)), X = n.q.x, Y = n.q.y + n.pr + 4; if (al < 0.03 || X < -80 || X > this.w + 80 || Y < -20 || Y > this.h) return;
      x.font = `${px}px ${this.letra}`; const w = x.measureText(n.nombre).width / 2 + 3;
      if (!forzar && puestos.some(p => Math.abs(p[0] - X) < p[2] + w && Math.abs(p[1] - Y) < px + 1)) return;
      puestos.push([X, Y, w]); x.fillStyle = rgba(C.texto, al); x.fillText(n.nombre, X, Y);
    };
    if (foco) { poner(foco, Math.max(L, 0.2), true); for (const n of foco.vecinos) if (n.q && n.q.z > 10) poner(n, L * 0.9); }
    if (!this.movil || !this.moviendo) for (const n of orden.filter(n => n.pr > 5.2 - fade).sort((a, c) => c.pr - a.pr)) if (n !== foco && !(foco && foco.vecinos.has(n))) poner(n, Math.max(0, Math.min(1, (n.pr - 5.2 + fade) / 4)) * n.bruma * (1 - 0.85 * L));
  }
  apuntar() {
    if (this.tomada) { this.sobre = this.tomada; return; }
    this.sobre = this.raton ? null : this.fijada || null; let mejor = 1e9;
    if (this.raton) for (const n of this.notas) if (n.q.z > 10 && n.q.z < mejor && Math.hypot(n.q.x - this.raton[0], n.q.y - this.raton[1]) < Math.max(n.pr + 2, 7)) { mejor = n.q.z; this.sobre = n; }
    this.lienzo.style.cursor = this.sobre ? 'pointer' : 'grab';
  }
}

/* ---------- proyecto y leyenda ---------- */
/* Deja solo un proyecto; vacio = todos. Tambien descarta los enlaces que salen de el. */
function soloProyecto(notas, pares, proyecto) {
  if (!proyecto) return [notas, pares];
  const dentro = notas.filter(n => n.raiz === proyecto || n.id.startsWith(proyecto + '/')), ids = new Set(dentro.map(n => n.id));
  return [dentro, pares.filter(([a, b]) => ids.has(a) && ids.has(b))];
}
/* Filas `| color | consulta | significado |` de la nota _Colores (o _Colors) del proyecto. */
function leerLeyenda(texto) {
  const filas = [];
  for (const l of texto.split('\n')) {
    const m = l.match(/^\|\s*`?(#[0-9a-fA-F]{6})`?\s*\|[^|]*\|\s*([^|]+?)\s*\|/);
    if (m && !filas.some(f => f.color === m[1].toLowerCase())) filas.push({ color: m[1].toLowerCase(), nombre: m[2] });
  }
  return filas;
}
/* Solo las filas cuyo color se ve de verdad en alguna nota. */
function leyendaVisible(filas, notas) {
  const hex = c => '#' + c.map(v => v.toString(16).padStart(2, '0')).join(''), usados = new Set(notas.filter(n => n.rgb).map(n => hex(n.rgb)));
  return filas.filter(f => usados.has(f.color));
}
/* Controles sobre el lienzo: selector de proyecto y leyenda. */
class Panel {
  constructor(caja, alElegir) {
    this.el = document.createElement('div'); this.el.className = 'project-spheres-panel';
    this.lista = document.createElement('select'); this.lista.className = 'dropdown'; this.lista.setAttribute('aria-label', tx('proyecto'));
    this.lista.addEventListener('change', () => alElegir(this.lista.value));
    this.leyenda = document.createElement('div'); this.leyenda.className = 'project-spheres-leyenda';
    this.el.append(this.lista, this.leyenda); caja.appendChild(this.el);
  }
  pintar(proyectos, elegido, filas) {
    this.lista.replaceChildren(...['', ...proyectos].map(p => { const o = document.createElement('option'); o.value = p; o.textContent = p || tx('todos'); return o; }));
    this.lista.value = elegido;
    this.leyenda.replaceChildren(...filas.map(f => {
      const d = document.createElement('div'), c = document.createElement('span'); c.style.background = f.color; d.append(c, f.nombre); return d;
    }));
  }
}

/* ---------- Obsidian ---------- */
const etiquetas = c => {
  const t = ((c && c.frontmatter) || {}).tags || [], l = Array.isArray(t) ? t : String(t).split(/[\s,]+/);
  return [...l, ...((c && c.tags) || []).map(x => x.tag)].filter(Boolean).map(x => String(x).replace(/^#/, '').toLowerCase());
};
class Vista extends ItemView {
  constructor(hoja, plugin) { super(hoja); this.plugin = plugin; }
  getViewType() { return VISTA; }
  getDisplayText() { return tx('vista'); }
  getIcon() { return 'orbit'; }
  async onOpen() {
    this.contentEl.empty(); this.contentEl.addClass('project-spheres');
    this.grafo = new Grafo(this.contentEl, { abrir: (n, aparte) => { if (!n.falta) this.app.workspace.openLinkText(n.id, '', aparte ? 'split' : 'tab'); }, guardar: s => this.guardar(s) }, Platform.isMobile);
    this.panel = new Panel(this.contentEl, async p => { this.plugin.datos.proyecto = p; await this.plugin.saveData(this.plugin.datos); this.grafo.tocado = false; await this.cargar(); });
    await this.cargar();
  }
  /* Las posiciones se guardan solo en este dispositivo, sin nombres de notas. */
  guardado() { const s = this.app.loadLocalStorage('project-spheres'); return s && s.p && s.g ? s : null; }
  guardar(s) {
    const antes = this.guardado(); // conserva los demas proyectos y olvida las notas borradas
    if (antes) { s.g = Object.assign(antes.g, s.g); for (const k in antes.p) if (!(k in s.p) && this.ids.has(k)) s.p[k] = antes.p[k]; }
    try { this.app.saveLocalStorage('project-spheres', s); } catch (e) { /* sin espacio: se recalcula la proxima vez */ }
  }
  async onClose() { if (this.grafo) this.grafo.destruir(); this.grafo = null; }
  async cargar() {
    const { vault, metadataCache } = this.app; let ajustes = {};
    try { ajustes = JSON.parse(await vault.adapter.read(`${vault.configDir}/graph.json`)); } catch (e) { /* ajustes por defecto */ }
    if (!this.grafo) return;
    const notas = vault.getMarkdownFiles().map(f => ({ id: f.path, nombre: f.basename, props: (metadataCache.getFileCache(f) || {}).frontmatter || {}, etiquetas: etiquetas(metadataCache.getFileCache(f)) }));
    const pares = []; for (const [a, d] of Object.entries(metadataCache.resolvedLinks)) for (const b in d) pares.push([a, b]);
    if (!ajustes.hideUnresolved) { // enlaces a notas que aun no existen, como en el clasico
      const vistas = new Set();
      for (const [a, d] of Object.entries(metadataCache.unresolvedLinks)) for (const b in d) {
        const id = '?' + b; if (!vistas.has(id)) { vistas.add(id); notas.push({ id, nombre: b, falta: true, raiz: a.includes('/') ? a.split('/')[0] : '' }); } pares.push([a, id]);
      }
    }
    const proyectos = [...new Set(notas.filter(n => !n.falta && n.id.includes('/')).map(n => n.id.split('/')[0]))].sort((a, b) => a.localeCompare(b));
    const elegido = proyectos.includes(this.plugin.datos.proyecto) ? this.plugin.datos.proyecto : '';
    let filas = [];
    const nota = elegido && LEYENDAS.map(l => vault.getFileByPath(`${elegido}/${l}`)).find(Boolean);
    if (nota) filas = leerLeyenda(await vault.cachedRead(nota));
    if (!this.grafo) return;
    const [ns, ps] = soloProyecto(notas, pares, elegido);
    const firma = resumen(JSON.stringify([elegido, ajustes, ns.map(n => n.id), ps]));
    if (firma === this.firma) { // mismas notas y enlaces: basta con repasar los colores
      const idx = new Map(ns.map(n => [n.id, n])); for (const n of this.grafo.notas) { const m = idx.get(n.id); n.props = m.props; n.etiquetas = m.etiquetas; }
      colorear(this.grafo.notas, ajustes.colorGroups); this.grafo.despertar();
    } else {
      this.firma = firma; this.ids = new Set(notas.map(n => resumen(n.id))); this.grafo.datos(ns, ps, ajustes, this.guardado());
    }
    this.panel.pintar(proyectos, elegido, leyendaVisible(filas, this.grafo.notas));
  }
}
module.exports = class ProjectSpheres extends Plugin {
  async onload() {
    this.datos = Object.assign({ proyecto: '' }, await this.loadData());
    this.registerView(VISTA, h => new Vista(h, this));
    this.addRibbonIcon('orbit', tx('vista'), () => this.abrir());
    this.addCommand({ id: 'open', name: tx('abrir'), callback: () => this.abrir() });
    let espera; const refrescar = () => { clearTimeout(espera); espera = setTimeout(() => this.app.workspace.getLeavesOfType(VISTA).forEach(h => h.view.cargar && h.view.cargar()), 1500); };
    this.registerEvent(this.app.metadataCache.on('resolved', refrescar));
    this.registerEvent(this.app.vault.on('delete', refrescar)); this.registerEvent(this.app.vault.on('rename', refrescar));
    this.register(() => clearTimeout(espera));
  }
  async abrir() {
    const w = this.app.workspace, l = w.getLeavesOfType(VISTA)[0];
    if (l) return w.revealLeaf(l);
    const h = w.getLeaf('tab'); await h.setViewState({ type: VISTA, active: true }); w.revealLeaf(h);
  }
};
module.exports.Grafo = Grafo;
Object.assign(module.exports, { Panel, soloProyecto, leerLeyenda, leyendaVisible });
