// Datos guardados en el móvil (IndexedDB). Todo se carga en memoria al abrir: son pocos datos.
export const STORES = ['categoria', 'cierre', 'gasto', 'empleado', 'nomina', 'emitida', 'ajustes'];
export const S = { categoria: [], cierre: [], gasto: [], empleado: [], nomina: [], emitida: [], ajustes: {} };
let idb;

const req = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const done = t => new Promise((res, rej) => { t.oncomplete = () => res(); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error); });
const store = (n, m = 'readonly') => idb.transaction(n, m).objectStore(n);

const CATS = [['Harina y masas', 1], ['Quesos y lácteos', 1], ['Carnes y embutidos', 1], ['Verduras y frutas', 1], ['Salsas y conservas', 1],
  ['Bebidas', 0], ['Envases y embalajes', 0], ['Suministros (luz, agua, gas, teléfono)', 0], ['Alquiler del local', 0],
  ['Servicios profesionales (gestoría, seguros)', 0], ['Mantenimiento y reparaciones', 0], ['Limpieza', 0], ['Publicidad', 0], ['Otros', 0]];

export async function init() {
  idb = await new Promise((res, rej) => {
    const r = indexedDB.open('mamamuu', 1);
    r.onupgradeneeded = () => {
      const d = r.result;
      for (const s of STORES) d.createObjectStore(s, { keyPath: s === 'ajustes' ? 'clave' : 'id' });
      d.createObjectStore('adj', { keyPath: 'name' });
    };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  await cargar();
  if (!S.categoria.length) {
    for (let i = 0; i < CATS.length; i++) await save('categoria', { nombre: CATS[i][0], materia: !!CATS[i][1], activa: true, orden: i });
    await setAjuste('tipo_a', '10'); await setAjuste('tipo_b', '21');
  }
}

async function cargar() {
  for (const s of STORES) {
    const all = await req(store(s).getAll());
    if (s === 'ajustes') { S.ajustes = {}; all.forEach(a => S.ajustes[a.clave] = a.valor); } else S[s] = all;
  }
}

export async function save(s, obj) {
  if (!obj.id) obj.id = S[s].reduce((m, x) => Math.max(m, x.id), 0) + 1;
  await req(store(s, 'readwrite').put(obj));
  const i = S[s].findIndex(x => x.id === obj.id);
  if (i >= 0) S[s][i] = obj; else S[s].push(obj);
  return obj;
}
export async function del(s, id) {
  await req(store(s, 'readwrite').delete(id));
  S[s] = S[s].filter(x => x.id !== id);
}
export async function setAjuste(clave, valor) {
  await req(store('ajustes', 'readwrite').put({ clave, valor: String(valor) }));
  S.ajustes[clave] = String(valor);
}
export const ajuste = c => S.ajustes[c];
export const tipoA = () => parseInt(S.ajustes.tipo_a) || 10;
export const tipoB = () => parseInt(S.ajustes.tipo_b) || 21;

/** Una nómina por empleado y mes. */
export async function saveNomina(n) {
  const ex = S.nomina.find(x => x.empleadoId === n.empleadoId && x.mes === n.mes);
  if (ex) n.id = ex.id;
  return save('nomina', n);
}
export function ultimaNomina(empleadoId, antesDeMes) {
  return S.nomina.filter(n => n.empleadoId === empleadoId && n.mes < antesDeMes).sort((a, b) => b.mes.localeCompare(a.mes))[0] || null;
}
export async function delEmpleado(id) {
  for (const n of S.nomina.filter(n => n.empleadoId === id)) await del('nomina', n.id);
  await del('empleado', id);
}

// ---- fotos y PDF de facturas ----
export const putAdj = (name, blob) => req(store('adj', 'readwrite').put({ name, blob }));
export const getAdj = async name => (await req(store('adj').get(name)))?.blob || null;
export const allAdj = () => req(store('adj').getAll());
export async function limpiarAdj() {
  const usados = new Set([...S.gasto.map(g => g.foto), ...S.emitida.map(e => e.archivo)].filter(Boolean));
  for (const a of await allAdj()) if (!usados.has(a.name)) await req(store('adj', 'readwrite').delete(a.name));
}

// ---- copia completa ----
export function volcar() {
  const tablas = {};
  for (const s of STORES) tablas[s] = s === 'ajustes' ? Object.entries(S.ajustes).map(([clave, valor]) => ({ clave, valor })) : S[s];
  return { app: 'mamamuu', version: 1, tablas };
}
export async function restaurar(json, adjuntos) {
  if (json.app !== 'mamamuu') throw new Error('El archivo no es una copia de Mamá Muu');
  const names = [...STORES, 'adj'];
  const t = idb.transaction(names, 'readwrite');
  for (const s of names) t.objectStore(s).clear();
  for (const s of STORES) for (const row of json.tablas[s] || []) t.objectStore(s).put(row);
  for (const a of adjuntos) t.objectStore('adj').put(a);
  await done(t);
  await cargar();
}
