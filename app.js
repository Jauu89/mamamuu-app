import * as D from './db.js';
import { S } from './db.js';
import { esc, eur, parseCents, centsToField, baseDe, ivaDe, hoy, ymNow, addMonths, ultimoDia, fechaLarga, mesLargo, diasEntre, rango, tituloPeriodo, pasoPeriodo } from './util.js';
import { resumen } from './report.js';
import * as X from './export.js';

const $ = s => document.querySelector(s);
const val = id => document.getElementById(id).value;
const TIPOS_GASTO = [21, 10, 4, 0];

let V = { tab: 'caja', sub: null, p: {} };
const stack = [];
let M = ymNow();                              // mes que se está viendo en Caja, Gastos y Personal
let R = { p: 'mes', ym: ymNow() };            // pestaña Resumen
let G = { p: 'tri', ym: addMonths(ymNow(), -1) }; // paquete para la gestoría
let installEvt = null;

// ------------------------------------------------------------------ piezas de pantalla
const row = (l, r, o = {}) => `<div class="row ${o.b ? 'b' : ''}"><span>${esc(l)}</span><span class="${o.c || ''}">${esc(r)}</span></div>`;
const card = (inner, act = '', data = '') => `<div class="card ${act ? 'tap' : ''}" ${act ? `data-act="${act}" ${data}` : ''}>${inner}</div>`;
const btn = (t, act, o = {}) => `<button class="btn ${o.cls || ''}" data-act="${act}" ${o.data || ''} ${o.dis ? 'disabled' : ''} ${o.id ? `id="${o.id}"` : ''}>${t}</button>`;
const inp = (label, id, v = '', o = {}) => `<div class="f"><label for="${id}">${label}</label><input id="${id}" value="${esc(v)}" ${o.money ? 'inputmode="decimal" autocomplete="off"' : ''} ${o.type ? `type="${o.type}"` : ''} ${o.list ? `list="${o.list}"` : ''}>${o.hint ? `<div class="hint">${o.hint}</div>` : ''}</div>`;
const money = (label, id, c, hint) => inp(label, id, centsToField(c), { money: 1, hint });
const sel = (label, id, opts, cur) => `<div class="f"><label for="${id}">${label}</label><select id="${id}">${opts.map(([v, t]) => `<option value="${esc(v)}" ${String(v) === String(cur) ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></div>`;
const selector = (t, prev, next) => `<div class="sel"><button data-act="${prev}">◀</button><b>${esc(t)}</b><button data-act="${next}">▶</button></div>`;
const chips = (cur, act) => `<div class="chips">${[['mes', 'Mes'], ['tri', 'Trimestre'], ['año', 'Año']].map(([v, t]) => `<div class="chip ${cur === v ? 'on' : ''}" data-act="${act}" data-v="${v}">${t}</div>`).join('')}</div>`;
const tipoTxt = t => (t === 0 ? 'Exento / sin IVA' : t + ' %');

function toast(t) { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 2800); }

// ------------------------------------------------------------------ navegación
function push(sub, p = {}) { stack.push(V); history.pushState({ n: stack.length }, ''); V = { tab: V.tab, sub, p }; render(); scrollTo(0, 0); }
function back() { if (stack.length) history.back(); else { V = { tab: V.tab, sub: null, p: {} }; render(); } }
window.addEventListener('popstate', () => { if (stack.length) { V = stack.pop(); render(); } });
function goTab(t) { stack.length = 0; V = { tab: t, sub: null, p: {} }; render(); scrollTo(0, 0); }

const TABS = [['caja', '💶', 'Caja'], ['gastos', '🧾', 'Gastos'], ['personal', '👥', 'Personal'], ['resumen', '📊', 'Resumen'], ['mas', '☰', 'Más']];

function render() {
  const s = (V.sub ? SUB[V.sub] : TAB[V.tab])();
  $('#app').innerHTML = `<header>${stack.length ? '<button class="back" data-act="back" aria-label="Atrás">←</button>' : '<img src="icons/logo.png" alt="">'}<h1>${esc(s.title)}</h1></header>
  <main>${s.html}</main>${s.fab ? `<button class="fab" data-act="${s.fab[1]}">＋ ${s.fab[0]}</button>` : ''}
  <nav>${TABS.map(([k, i, t]) => `<button data-act="tab" data-v="${k}" class="${V.tab === k ? 'on' : ''}"><span>${i}</span>${t}</button>`).join('')}</nav>`;
  s.mount?.();
}

// ------------------------------------------------------------------ CAJA
function avisoCopia() {
  const u = D.ajuste('ultima_copia');
  return (S.cierre.length || S.gasto.length) && (!u || diasEntre(u, hoy()) >= 7);
}

function TAB_caja() {
  const d = M + '-01', h = ultimoDia(M);
  const lista = S.cierre.filter(c => c.fecha >= d && c.fecha <= h).sort((a, b) => b.fecha.localeCompare(a.fecha) || b.id - a.id);
  const r = resumen(d, h);
  let html = '';
  if (avisoCopia()) html += card('<b class="red">⚠ Hace tiempo que no haces copia de seguridad</b><div>Toca aquí para hacerla ahora.</div>', 'toCopias');
  if (installEvt) html += card('<b>📲 Instala la app en el móvil</b><div>Toca aquí y quedará con su icono, como una app normal.</div>', 'install');
  html += selector(mesLargo(M), 'mesPrev', 'mesNext');
  html += card(row('Ventas del mes (con IVA)', eur(r.ventasTotal), { b: 1 }) + row('Días con cierre', r.numCierres));
  if (!lista.length) html += '<p class="small" style="padding:8px">Aún no hay cierres este mes. Pulsa «Cerrar caja».</p>';
  for (const c of lista) html += card(row(fechaLarga(c.fecha), eur(c.ventasA + c.ventasB), { b: 1 }) +
    `<div class="small">Efectivo ${eur(c.efectivo)} · Tarjeta ${eur(c.tarjeta)}${c.delivery ? ' · Delivery ' + eur(c.delivery) : ''}</div>` +
    (c.efectivo + c.tarjeta + c.delivery !== c.ventasA + c.ventasB ? `<div class="small red">Descuadre: ${eur(c.efectivo + c.tarjeta + c.delivery - c.ventasA - c.ventasB)}</div>` : ''), 'editCierre', `data-id="${c.id}"`);
  return { title: 'Cierre de caja', html, fab: ['Cerrar caja', 'newCierre'] };
}

function SUB_cierre() {
  const c = V.p.c;
  const html = `${inp('Fecha', 'c_fecha', c.fecha, { type: 'date' })}
  <h2>Ventas del día (IVA incluido)</h2>
  ${money(`Comida y bebida al ${c.tipoA} %`, 'c_a', c.ventasA, 'Pizzas, comida y bebida en el local o para llevar')}
  ${money(`Ventas al ${c.tipoB} % (si hay)`, 'c_b', c.ventasB, 'Alcohol envasado o refrescos azucarados para llevar, tabaco')}
  <h2>Cobros del día</h2>
  ${money('Efectivo', 'c_ef', c.efectivo)}${money('Tarjeta', 'c_ta', c.tarjeta)}${money('Delivery (Glovo, etc.)', 'c_de', c.delivery)}
  ${inp('Notas', 'c_notas', c.notas)}
  <div class="card" id="c_sum"></div>
  ${btn('Guardar cierre', 'saveCierre', { id: 'c_save' })}
  ${c.id ? btn('Eliminar cierre', 'delCierre', { cls: 'sec' }) : ''}`;
  const calc = () => {
    const g = id => parseCents(val(id));
    const [a, b, ef, ta, de] = ['c_a', 'c_b', 'c_ef', 'c_ta', 'c_de'].map(g);
    const ok = [a, b, ef, ta, de].every(x => x !== null);
    const tv = (a || 0) + (b || 0), co = (ef || 0) + (ta || 0) + (de || 0), dsc = co - tv;
    $('#c_sum').innerHTML = row('Total ventas', eur(tv), { b: 1 }) + row('Base imponible', eur(baseDe(a || 0, c.tipoA) + baseDe(b || 0, c.tipoB))) +
      row('IVA', eur(ivaDe(a || 0, c.tipoA) + ivaDe(b || 0, c.tipoB))) + row('Total cobrado', eur(co)) +
      (dsc === 0 ? row('Cuadra ✔', '', { b: 1, c: 'green' }) : row('Descuadre', eur(dsc), { b: 1, c: 'red' }));
    $('#c_save').disabled = !(ok && tv > 0);
  };
  return { title: c.id ? 'Editar cierre' : 'Cierre de caja', html, mount() { ['c_a', 'c_b', 'c_ef', 'c_ta', 'c_de'].forEach(i => $('#' + i).addEventListener('input', calc)); calc(); } };
}

// ------------------------------------------------------------------ GASTOS
function TAB_gastos() {
  const d = M + '-01', h = ultimoDia(M);
  const lista = S.gasto.filter(g => g.fecha >= d && g.fecha <= h).sort((a, b) => b.fecha.localeCompare(a.fecha) || b.id - a.id);
  const cats = Object.fromEntries(S.categoria.map(c => [c.id, c.nombre]));
  const sinPagar = lista.filter(g => !g.pagado);
  let html = selector(mesLargo(M), 'mesPrev', 'mesNext');
  html += card(row('Total gastos del mes', eur(lista.reduce((s, g) => s + g.total, 0)), { b: 1 }) + (sinPagar.length ? row('Pendiente de pago', eur(sinPagar.reduce((s, g) => s + g.total, 0)), { c: 'red' }) : ''));
  if (!lista.length) html += '<p class="small" style="padding:8px">No hay gastos este mes.</p>';
  for (const g of lista) html += card(row(g.proveedor, eur(g.total), { b: 1 }) +
    `<div class="small">${fechaLarga(g.fecha)} · ${esc(cats[g.catId] || 'Sin categoría')} · IVA ${g.tipo}%${g.foto ? ' · 📎 con factura' : ''}${g.pagado ? '' : ' · <span class="red">Sin pagar</span>'}</div>`, 'editGasto', `data-id="${g.id}"`);
  return { title: 'Gastos', html, fab: ['Nuevo gasto', 'newGasto'] };
}

function SUB_gasto() {
  const g = V.p.g;
  const cats = S.categoria.filter(c => c.activa || c.id === g.catId);
  const provs = [...new Set([...S.gasto].sort((a, b) => b.fecha.localeCompare(a.fecha)).map(x => x.proveedor))];
  const html = `${inp('Fecha', 'g_fecha', g.fecha, { type: 'date' })}
  ${inp('Proveedor', 'g_prov', g.proveedor, { list: 'provs' })}<datalist id="provs">${provs.map(p => `<option value="${esc(p)}">`).join('')}</datalist>
  ${inp('Nº de factura (opcional)', 'g_num', g.numero)}
  ${sel('Categoría', 'g_cat', cats.map(c => [c.id, c.nombre]), g.catId)}
  ${money('Total factura (IVA incluido)', 'g_total', g.total)}
  ${sel('Tipo de IVA', 'g_tipo', TIPOS_GASTO.map(t => [t, tipoTxt(t)]), g.tipo)}
  <div class="card" id="g_sum"></div>
  <label class="sw"><span>Ya está pagado</span><input type="checkbox" id="g_pag" ${g.pagado ? 'checked' : ''}></label>
  <h2>Factura (foto o PDF)</h2><div id="adj"></div>
  <input type="file" id="f_cam" accept="image/*" capture="environment" hidden><input type="file" id="f_file" accept="image/*,application/pdf" hidden>
  ${inp('Notas', 'g_notas', g.notas)}
  ${btn('Guardar gasto', 'saveGasto', { id: 'g_save' })}
  ${g.id ? btn('Eliminar gasto', 'delGasto', { cls: 'sec' }) : ''}`;
  const calc = () => {
    const t = parseCents(val('g_total')), tipo = +val('g_tipo');
    $('#g_sum').innerHTML = t ? row('Base imponible', eur(baseDe(t, tipo))) + row(`IVA (${tipo} %)`, eur(ivaDe(t, tipo))) + row('Total', eur(t), { b: 1 }) : '<span class="small">Escribe el total de la factura</span>';
    $('#g_save').disabled = !(t && val('g_prov').trim() && val('g_cat'));
  };
  const adj = () => {
    const f = V.p.foto;
    $('#adj').innerHTML = (f ? `<div class="two">${btn('Ver adjunto', 'verAdj', { cls: 'am sm', data: `data-n="${esc(f)}"` })}${btn('Quitar', 'quitarAdj', { cls: 'sec sm' })}</div>` : '') +
      `<div class="two" style="margin-top:8px">${btn('📷 Hacer foto', 'camara', { cls: 'sec' })}${btn('📎 Elegir archivo', 'archivo', { cls: 'sec' })}</div>`;
  };
  return {
    title: g.id ? 'Editar gasto' : 'Nuevo gasto', html,
    mount() {
      adj(); calc();
      ['g_total', 'g_prov', 'g_tipo', 'g_cat'].forEach(i => $('#' + i).addEventListener('input', calc));
      $('#g_prov').addEventListener('change', () => {  // si el proveedor ya existe, se rellenan categoría e IVA como la última vez
        if (g.id) return;
        const u = [...S.gasto].sort((a, b) => b.fecha.localeCompare(a.fecha) || b.id - a.id).find(x => x.proveedor.toLowerCase() === val('g_prov').trim().toLowerCase());
        if (u) { $('#g_cat').value = u.catId; $('#g_tipo').value = u.tipo; calc(); }
      });
      for (const i of ['f_cam', 'f_file']) $('#' + i).addEventListener('change', async e => {
        const f = e.target.files[0]; if (!f) return;
        try { V.p.foto = await guardarArchivo(f); adj(); toast('Adjunto guardado ✔'); } catch (err) { toast('No se pudo guardar el archivo'); }
        e.target.value = '';
      });
    },
  };
}

/** Guarda una foto (reducida) o un PDF dentro de la app. Devuelve el nombre. */
async function guardarArchivo(file) {
  const id = crypto.randomUUID();
  if (file.type === 'application/pdf') { await D.putAdj(id + '.pdf', file); return id + '.pdf'; }
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const k = Math.min(1, 1800 / Math.max(bmp.width, bmp.height));
  const cv = document.createElement('canvas'); cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k);
  cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
  const blob = await new Promise(r => cv.toBlob(r, 'image/jpeg', 0.82));
  await D.putAdj(id + '.jpg', blob); return id + '.jpg';
}

// ------------------------------------------------------------------ PERSONAL
function propuesta(e) {
  const ex = S.nomina.find(n => n.empleadoId === e.id && n.mes === M);
  if (ex) return ex;
  const u = D.ultimaNomina(e.id, M);
  return { empleadoId: e.id, mes: M, bruto: u?.bruto || 0, ssEmpresa: u?.ssEmpresa || 0, neto: u?.neto || 0 };
}
const registrada = e => S.nomina.find(n => n.empleadoId === e.id && n.mes === M);

function TAB_personal() {
  const emps = S.empleado.filter(e => e.activo || registrada(e)).sort((a, b) => a.nombre.localeCompare(b.nombre));
  const total = S.nomina.filter(n => n.mes === M).reduce((s, n) => s + n.bruto + n.ssEmpresa, 0);
  let html = selector(mesLargo(M), 'mesPrev', 'mesNext');
  html += card(row('Coste de personal del mes', eur(total), { b: 1 }) + '<div class="small">Salario bruto + Seguridad Social a cargo de la empresa</div>');
  if (!emps.length) html += '<p class="small" style="padding:8px">Añade a tus empleados con el botón «Empleados».</p>';
  const pend = emps.filter(e => !registrada(e) && D.ultimaNomina(e.id, M));
  if (pend.length) html += btn(`Registrar ${pend.length} nómina(s) igual que el mes anterior`, 'nominasTodas');
  for (const e of emps) {
    const n = registrada(e), p = propuesta(e);
    html += card(row(e.nombre + (e.activo ? '' : ' (baja)'), n ? eur(n.bruto + n.ssEmpresa) : '—', { b: 1 }) +
      (n ? `<div class="small">Bruto ${eur(n.bruto)} · SS empresa ${eur(n.ssEmpresa)} · Neto ${eur(n.neto)}</div>`
        : `<div class="small red">Sin registrar${p.bruto ? ' · propuesta del mes anterior: ' + eur(p.bruto + p.ssEmpresa) : ''}</div>`), 'editNomina', `data-id="${e.id}"`);
  }
  return { title: 'Personal', html, fab: ['Empleados', 'empleados'] };
}

function SUB_nomina() {
  const { e, n, existe } = V.p;
  const html = `<h2>${mesLargo(n.mes)}</h2>${!existe && n.bruto ? '<p class="small">Rellenada con los importes del mes anterior. Cambia lo que haga falta.</p>' : ''}
  ${money('Salario bruto', 'n_b', n.bruto)}${money('Seguridad Social a cargo de la empresa', 'n_s', n.ssEmpresa)}${money('Líquido a pagar al empleado (neto)', 'n_n', n.neto)}
  <div class="card" id="n_sum"></div>${btn('Guardar nómina', 'saveNomina', { id: 'n_save' })}
  ${existe ? btn('Quitar nómina de este mes', 'delNomina', { cls: 'sec' }) : ''}`;
  const calc = () => {
    const [b, s, nn] = ['n_b', 'n_s', 'n_n'].map(i => parseCents(val(i)));
    $('#n_sum').innerHTML = row('Coste para la empresa', eur((b || 0) + (s || 0)), { b: 1 });
    $('#n_save').disabled = ![b, s, nn].every(x => x !== null) || (b + s) <= 0;
  };
  return { title: 'Nómina de ' + e.nombre, html, mount() { ['n_b', 'n_s', 'n_n'].forEach(i => $('#' + i).addEventListener('input', calc)); calc(); } };
}

function SUB_empleados() {
  const lista = [...S.empleado].sort((a, b) => b.activo - a.activo || a.nombre.localeCompare(b.nombre));
  const html = `<p class="small">Si un empleado deja de trabajar, ponlo de baja: no aparecerá en los meses siguientes pero se conserva su historial.</p>
  <div class="card"><div class="two" style="grid-template-columns:1fr auto">${inp('Nuevo empleado', 'e_new', '')}${btn('Añadir', 'addEmpleado', { cls: 'sm' })}</div></div>
  ${lista.map(e => card(`${inp('Nombre', 'e_n' + e.id, e.nombre)}
    <label class="sw" style="margin:8px 0"><span>${e.activo ? 'En plantilla' : 'De baja'}</span><input type="checkbox" data-act="actEmpleado" data-id="${e.id}" ${e.activo ? 'checked' : ''}></label>
    <div class="two">${btn('Guardar nombre', 'nomEmpleado', { cls: 'sm', data: `data-id="${e.id}"` })}${btn('Borrar', 'delEmpleado', { cls: 'sec sm', data: `data-id="${e.id}"` })}</div>`)).join('')}`;
  return { title: 'Empleados', html };
}

// ------------------------------------------------------------------ RESUMEN
function TAB_resumen() {
  const [d, h] = rango(R.p, R.ym);
  const r = resumen(d, h);
  let html = chips(R.p, 'perRes') + selector(tituloPeriodo(R.p, R.ym), 'resPrev', 'resNext');
  html += card('<b>Cuánto has ganado</b>' + row('Has vendido (sin IVA)', eur(r.ventasBase)) + row('Compras y facturas', '− ' + eur(r.gastosBase)) + row('Personal', '− ' + eur(r.personal)) + '<hr>' +
    row(r.resultado >= 0 ? 'Te ha quedado' : 'Has perdido', eur(Math.abs(r.resultado)), { b: 1, c: r.resultado >= 0 ? 'green' : 'red' }) + '<div class="small">Antes de impuestos sobre el beneficio.</div>');
  html += card('<b>IVA con Hacienda</b>' + row('IVA que has cobrado a clientes', eur(r.ivaRepercutido)) + row('IVA que has pagado en facturas', '− ' + eur(r.ivaSoportado)) + '<hr>' +
    row(r.ivaAIngresar >= 0 ? 'A pagar a Hacienda' : 'A tu favor', eur(Math.abs(r.ivaAIngresar)), { b: 1, c: r.ivaAIngresar >= 0 ? 'red' : 'green' }));
  if (r.foodCost !== null) html += card('<b>Ingredientes</b>' + `<div>De cada 100 € que vendes, ${Math.round(r.foodCost)} € se van en ingredientes.</div><div class="small">Lo normal en una pizzería suele estar entre 25 y 35.</div>`);
  if (r.porCategoria.length) html += card('<b>En qué se ha ido el dinero</b>' + r.porCategoria.map(([n, v]) => row(n, eur(v))).join(''));
  if (r.descuadre) html += card(`<span class="red">La caja no ha cuadrado en este periodo: diferencia total ${eur(r.descuadre)}</span>`);
  return { title: 'Resumen', html };
}

// ------------------------------------------------------------------ MÁS
const big = (t, sub, act) => btn(`${t}${sub ? `<small>${sub}</small>` : ''}`, act);
function TAB_mas() {
  return { title: 'Más', html: big('Copia de seguridad', 'Guarda tus datos y envía los papeles a la gestoría', 'toCopias') +
    big('Facturas que hemos emitido', 'Las pocas que hacéis a clientes', 'toFacturas') + big('Ajustes', 'Categorías de gastos, tipos de IVA e instalación', 'toAjustes') +
    '<p class="small" style="margin-top:14px">Mamá Muu · Castroverde (Lugo)</p>' };
}

function SUB_facturas() {
  const y = V.p.y;
  const lista = S.emitida.filter(x => x.fecha.startsWith(y)).sort((a, b) => b.fecha.localeCompare(a.fecha));
  const html = selector('Año ' + y, 'yPrev', 'yNext') +
    '<p class="small">Aquí solo se guardan las facturas que ya hayas hecho con otro programa. Si ya metiste esa venta en el cierre de caja, no la apuntes aquí también.</p>' +
    (lista.length ? '' : '<p class="small" style="padding:8px">No hay facturas este año.</p>') +
    lista.map(x => card(row(x.cliente || 'Sin cliente', eur(x.total), { b: 1 }) + `<div class="small">${fechaLarga(x.fecha)} · Nº ${esc(x.numero)} · IVA ${x.tipo}%${x.archivo ? ' · 📎' : ''}</div>`, 'editEmitida', `data-id="${x.id}"`)).join('');
  return { title: 'Facturas emitidas', html, fab: ['Nueva', 'newEmitida'] };
}

function SUB_emitida() {
  const x = V.p.x;
  const html = `${inp('Fecha', 'x_fecha', x.fecha, { type: 'date' })}${inp('Número de factura', 'x_num', x.numero)}${inp('Cliente', 'x_cli', x.cliente)}
  ${money('Total (IVA incluido)', 'x_total', x.total)}${sel('Tipo de IVA', 'x_tipo', TIPOS_GASTO.map(t => [t, tipoTxt(t)]), x.tipo)}
  <h2>Archivo (foto o PDF)</h2><div id="adj"></div>
  <input type="file" id="f_cam" accept="image/*" capture="environment" hidden><input type="file" id="f_file" accept="image/*,application/pdf" hidden>
  ${inp('Notas', 'x_notas', x.notas)}${btn('Guardar factura', 'saveEmitida', { id: 'x_save' })}${x.id ? btn('Eliminar factura', 'delEmitida', { cls: 'sec' }) : ''}`;
  const adj = () => {
    const f = V.p.foto;
    $('#adj').innerHTML = (f ? `<div class="two">${btn('Ver archivo', 'verAdj', { cls: 'am sm', data: `data-n="${esc(f)}"` })}${btn('Quitar', 'quitarAdj', { cls: 'sec sm' })}</div>` : '') +
      `<div class="two" style="margin-top:8px">${btn('📷 Hacer foto', 'camara', { cls: 'sec' })}${btn('📎 Elegir archivo', 'archivo', { cls: 'sec' })}</div>`;
  };
  return {
    title: x.id ? 'Editar factura' : 'Nueva factura emitida', html,
    mount() {
      adj(); const calc = () => { $('#x_save').disabled = !parseCents(val('x_total')); }; calc(); $('#x_total').addEventListener('input', calc);
      for (const i of ['f_cam', 'f_file']) $('#' + i).addEventListener('change', async e => {
        const f = e.target.files[0]; if (!f) return;
        try { V.p.foto = await guardarArchivo(f); adj(); toast('Archivo guardado ✔'); } catch { toast('No se pudo guardar el archivo'); }
        e.target.value = '';
      });
    },
  };
}

// ------------------------------------------------------------------ COPIAS
function SUB_copias() {
  const u = D.ajuste('ultima_copia');
  const [d, h] = rango(G.p, G.ym);
  const html = card(`<b>Última copia: ${u ? fechaLarga(u) : 'nunca'}</b><div class="small">Haz una copia al menos una vez a la semana y envíatela a Google Drive o por correo. Los datos están solo en este móvil: sin copia, si se pierde o se borran los datos del navegador, se pierde todo.</div>`) +
    big('1. Hacer copia y enviarla', 'Elige Drive, correo o WhatsApp', 'copiaEnviar') +
    btn('Guardar copia en el móvil', 'copiaGuardar', { cls: 'sec' }) +
    `<label class="btn sec" style="display:block;text-align:center;color:var(--rojo)">Recuperar una copia (borra lo actual)<input type="file" id="f_rest" accept=".zip,application/zip" hidden></label>
    <hr><h2>Para la gestoría</h2><p class="small">Elige el periodo y envía un Excel con ventas, gastos, nóminas e IVA, junto con las fotos de las facturas.</p>` +
    chips(G.p, 'perGes') + selector(tituloPeriodo(G.p, G.ym), 'gesPrev', 'gesNext') +
    big('2. Enviar a la gestoría', 'Excel + fotos de facturas', 'gesEnviar') + btn('Guardar solo el Excel en el móvil', 'gesExcel', { cls: 'sec' }) +
    `<p class="small" id="pers"></p>`;
  return {
    title: 'Copia de seguridad', html,
    async mount() {
      $('#f_rest').addEventListener('change', async e => {
        const f = e.target.files[0]; e.target.value = ''; if (!f) return;
        if (!confirm('Se borrará todo lo que hay ahora en la app y se pondrá lo de la copia. ¿Seguro?')) return;
        try { await X.restaurarCopia(await f.arrayBuffer()); toast('Copia recuperada ✔'); M = ymNow(); render(); } catch (err) { toast('No se pudo: ' + err.message); }
      });
      const p = navigator.storage?.persisted ? await navigator.storage.persisted() : null;
      const el = $('#pers'); if (el) el.textContent = p ? '✔ El móvil protege los datos de esta app para que no se borren solos.' : 'Consejo: instala la app (Ajustes → Instalar) para que el móvil no borre los datos.';
    },
  };
}

function descargar(blob, nombre) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nombre; document.body.append(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
}
/** Envía el archivo con el menú de compartir del móvil; si no existe, lo descarga. */
async function entregar(blob, nombre, compartir = true) {
  const file = new File([blob], nombre, { type: blob.type });
  if (compartir && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: nombre }); return true; } catch (e) { if (e.name === 'AbortError') return false; }
  }
  descargar(blob, nombre); return true;
}

// ------------------------------------------------------------------ AJUSTES
function SUB_ajustes() {
  const html = `<h2>IVA de las ventas</h2><p class="small">Hostelería ahora: 10 % para comida y bebida, 21 % para alcohol envasado o refrescos azucarados para llevar. Solo cámbialo si la ley cambia. Afecta a los cierres nuevos; los antiguos conservan su IVA.</p>
  <div class="two">${inp('IVA normal %', 'a_a', D.tipoA())}${inp('IVA alto %', 'a_b', D.tipoB())}</div>${btn('Guardar IVA', 'saveIva', { cls: 'sec' })}
  <hr><h2>Instalar en el móvil</h2>${installEvt ? btn('📲 Instalar la app', 'install') : '<p class="small">Si no ves el botón: en Chrome, menú ⋮ → «Instalar aplicación» o «Añadir a pantalla de inicio». Si ya la tienes instalada, no hace falta.</p>'}
  <hr><h2>Categorías de gastos</h2><div class="card"><div class="two" style="grid-template-columns:1fr auto">${inp('Nueva categoría', 'k_new', '')}${btn('Añadir', 'addCat', { cls: 'sm' })}</div></div>
  ${S.categoria.map(c => card(`${inp('Nombre', 'k_n' + c.id, c.nombre)}
    <label class="sw" style="margin:6px 0"><span class="small">Es ingrediente (para calcular lo que gastas en comida)</span><input type="checkbox" id="k_m${c.id}" ${c.materia ? 'checked' : ''}></label>
    <label class="sw" style="margin:6px 0"><span class="small">Visible al apuntar gastos</span><input type="checkbox" id="k_a${c.id}" ${c.activa ? 'checked' : ''}></label>
    ${btn('Guardar', 'saveCat', { cls: 'sec sm', data: `data-id="${c.id}"` })}`)).join('')}`;
  return { title: 'Ajustes', html };
}

const TAB = { caja: TAB_caja, gastos: TAB_gastos, personal: TAB_personal, resumen: TAB_resumen, mas: TAB_mas };
const SUB = { cierre: SUB_cierre, gasto: SUB_gasto, nomina: SUB_nomina, empleados: SUB_empleados, facturas: SUB_facturas, emitida: SUB_emitida, copias: SUB_copias, ajustes: SUB_ajustes };

// ------------------------------------------------------------------ acciones
const A = {
  tab: el => goTab(el.dataset.v),
  back: () => back(),
  mesPrev() { M = addMonths(M, -1); render(); },
  mesNext() { M = addMonths(M, 1); render(); },
  toCopias() { stack.length = 0; V = { tab: 'mas', sub: null, p: {} }; push('copias'); },
  toFacturas() { push('facturas', { y: String(new Date().getFullYear()) }); },
  toAjustes() { push('ajustes'); },
  yPrev() { V.p.y = String(+V.p.y - 1); render(); },
  yNext() { V.p.y = String(+V.p.y + 1); render(); },
  async install() { if (!installEvt) return; installEvt.prompt(); await installEvt.userChoice; installEvt = null; render(); },

  // caja
  newCierre() { const ex = S.cierre.find(c => c.fecha === hoy()); push('cierre', { c: ex ? { ...ex } : { fecha: hoy(), ventasA: 0, tipoA: D.tipoA(), ventasB: 0, tipoB: D.tipoB(), efectivo: 0, tarjeta: 0, delivery: 0, notas: '' } }); },
  editCierre(el) { push('cierre', { c: { ...S.cierre.find(c => c.id === +el.dataset.id) } }); },
  async saveCierre() {
    const c = V.p.c, g = id => parseCents(val(id));
    const o = { ...c, fecha: val('c_fecha'), ventasA: g('c_a'), ventasB: g('c_b'), efectivo: g('c_ef'), tarjeta: g('c_ta'), delivery: g('c_de'), notas: val('c_notas').trim() };
    await D.save('cierre', o); toast('Cierre guardado ✔'); back();
  },
  async delCierre() { if (confirm('¿Seguro que quieres eliminar este cierre?')) { await D.del('cierre', V.p.c.id); back(); } },

  // gastos
  newGasto() { push('gasto', { g: { fecha: hoy(), proveedor: '', numero: '', catId: S.categoria.find(c => c.activa)?.id, total: 0, tipo: 10, pagado: true, foto: '', notas: '' }, foto: '' }); },
  editGasto(el) { const g = { ...S.gasto.find(x => x.id === +el.dataset.id) }; push('gasto', { g, foto: g.foto }); },
  async saveGasto() {
    const o = { ...V.p.g, fecha: val('g_fecha'), proveedor: val('g_prov').trim(), numero: val('g_num').trim(), catId: +val('g_cat'), total: parseCents(val('g_total')), tipo: +val('g_tipo'), pagado: $('#g_pag').checked, foto: V.p.foto || '', notas: val('g_notas').trim() };
    await D.save('gasto', o); await D.limpiarAdj(); toast('Gasto guardado ✔'); back();
  },
  async delGasto() { if (confirm('¿Seguro que quieres eliminar este gasto?')) { await D.del('gasto', V.p.g.id); await D.limpiarAdj(); back(); } },
  camara() { $('#f_cam').click(); }, archivo() { $('#f_file').click(); },
  async verAdj(el) { const b = await D.getAdj(el.dataset.n); if (b) window.open(URL.createObjectURL(b), '_blank'); else toast('No se encuentra el archivo'); },
  quitarAdj() { V.p.foto = ''; render(); },

  // personal
  empleados() { push('empleados'); },
  editNomina(el) { const e = S.empleado.find(x => x.id === +el.dataset.id); push('nomina', { e, n: { ...propuesta(e) }, existe: !!registrada(e) }); },
  async saveNomina() { const { e, n } = V.p; await D.saveNomina({ empleadoId: e.id, mes: n.mes, bruto: parseCents(val('n_b')), ssEmpresa: parseCents(val('n_s')), neto: parseCents(val('n_n')) }); toast('Nómina guardada ✔'); back(); },
  async delNomina() { const { e, n } = V.p; const x = registrada({ id: e.id }); if (x && confirm('¿Quitar la nómina de este mes?')) { await D.del('nomina', x.id); back(); } },
  async nominasTodas() { for (const e of S.empleado.filter(e => e.activo && !registrada(e) && D.ultimaNomina(e.id, M))) await D.saveNomina(propuesta(e)); toast('Nóminas registradas ✔'); render(); },
  async addEmpleado() { const n = val('e_new').trim(); if (n) { await D.save('empleado', { nombre: n, activo: true }); render(); } },
  async nomEmpleado(el) { const e = S.empleado.find(x => x.id === +el.dataset.id); const n = val('e_n' + e.id).trim(); if (n) { await D.save('empleado', { ...e, nombre: n }); toast('Guardado ✔'); render(); } },
  async actEmpleado(el) { const e = S.empleado.find(x => x.id === +el.dataset.id); await D.save('empleado', { ...e, activo: el.checked }); render(); },
  async delEmpleado(el) { const e = S.empleado.find(x => x.id === +el.dataset.id); if (confirm(`Se borrará ${e.nombre} y TODAS sus nóminas. Mejor ponlo de baja si solo ha dejado de trabajar. ¿Borrar?`)) { await D.delEmpleado(e.id); render(); } },

  // resumen
  perRes(el) { R.p = el.dataset.v; render(); },
  resPrev() { R.ym = addMonths(R.ym, -pasoPeriodo(R.p)); render(); },
  resNext() { R.ym = addMonths(R.ym, pasoPeriodo(R.p)); render(); },

  // facturas emitidas
  newEmitida() { push('emitida', { x: { fecha: hoy(), numero: '', cliente: '', total: 0, tipo: D.tipoA(), archivo: '', notas: '' }, foto: '' }); },
  editEmitida(el) { const x = { ...S.emitida.find(e => e.id === +el.dataset.id) }; push('emitida', { x, foto: x.archivo }); },
  async saveEmitida() { await D.save('emitida', { ...V.p.x, fecha: val('x_fecha'), numero: val('x_num').trim(), cliente: val('x_cli').trim(), total: parseCents(val('x_total')), tipo: +val('x_tipo'), archivo: V.p.foto || '', notas: val('x_notas').trim() }); await D.limpiarAdj(); toast('Factura guardada ✔'); back(); },
  async delEmitida() { if (confirm('¿Seguro?')) { await D.del('emitida', V.p.x.id); await D.limpiarAdj(); back(); } },

  // copias
  async copiaEnviar() { const b = await X.crearCopia(); if (await entregar(b, X.nombreCopia())) { await D.setAjuste('ultima_copia', hoy()); toast('Copia hecha ✔'); render(); } },
  async copiaGuardar() { descargar(await X.crearCopia(), X.nombreCopia()); await D.setAjuste('ultima_copia', hoy()); toast('Copia guardada en Descargas ✔'); render(); },
  perGes(el) { G.p = el.dataset.v; render(); },
  gesPrev() { G.ym = addMonths(G.ym, -pasoPeriodo(G.p)); render(); },
  gesNext() { G.ym = addMonths(G.ym, pasoPeriodo(G.p)); render(); },
  async gesEnviar() { const [d, h] = rango(G.p, G.ym); await entregar(await X.paqueteGestoria(d, h), `MamaMuu_gestoria_${d}_a_${h}.zip`); },
  async gesExcel() { const [d, h] = rango(G.p, G.ym); descargar(await X.excel(d, h), `MamaMuu_${d}_a_${h}.xlsx`); toast('Excel guardado en Descargas ✔'); },

  // ajustes
  async saveIva() { const a = parseInt(val('a_a')), b = parseInt(val('a_b')); if (a >= 0 && a <= 30 && b >= 0 && b <= 30) { await D.setAjuste('tipo_a', a); await D.setAjuste('tipo_b', b); toast('IVA guardado ✔'); } else toast('Escribe un número entre 0 y 30'); },
  async addCat() { const n = val('k_new').trim(); if (n) { await D.save('categoria', { nombre: n, materia: false, activa: true, orden: 1000 + S.categoria.length }); render(); } },
  async saveCat(el) { const c = S.categoria.find(x => x.id === +el.dataset.id); const n = val('k_n' + c.id).trim(); if (n) { await D.save('categoria', { ...c, nombre: n, materia: $('#k_m' + c.id).checked, activa: $('#k_a' + c.id).checked }); toast('Guardado ✔'); } },
};

document.addEventListener('click', async e => {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled || el.tagName === 'INPUT' && el.type === 'checkbox') return;
  try { await A[el.dataset.act]?.(el, e); } catch (err) { console.error(err); toast('Algo ha fallado: ' + err.message); }
});
document.addEventListener('change', async e => {
  const el = e.target; if (el.tagName === 'INPUT' && el.type === 'checkbox' && el.dataset.act) { try { await A[el.dataset.act](el); } catch (err) { toast('Algo ha fallado: ' + err.message); } }
});
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; if (!V.sub && V.tab === 'caja') render(); });
window.addEventListener('appinstalled', () => { installEvt = null; });

// ------------------------------------------------------------------ arranque
(async () => {
  try {
    await D.init();
    navigator.storage?.persist?.();
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
    history.replaceState({ n: 0 }, '');
    window.__app = { D, X, A };   // para pruebas
    render();
  } catch (err) {
    $('#app').innerHTML = `<main><div class="card"><b class="red">No se puede guardar datos en este navegador.</b><p>${esc(err.message || err)}</p><p class="small">Prueba a abrir la app con Chrome y fuera del modo incógnito.</p></div></main>`;
  }
})();
