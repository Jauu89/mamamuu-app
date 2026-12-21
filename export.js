// Copia de seguridad, Excel y paquete para la gestoría.
import * as D from './db.js';
import { S } from './db.js';
import { resumen } from './report.js';
import { zip, unzip, xlsx, E } from './zip.js';
import { baseDe, ivaDe, addMonths, ultimoDia, hoy } from './util.js';

const enc = new TextEncoder(), dec = new TextDecoder();

export async function crearCopia() {
  const files = [{ name: 'datos.json', data: enc.encode(JSON.stringify(D.volcar())) }];
  for (const a of await D.allAdj()) files.push({ name: 'adjuntos/' + a.name, data: new Uint8Array(await a.blob.arrayBuffer()) });
  return zip(files);
}

/** Sustituye todos los datos por los de la copia. */
export async function restaurarCopia(buf) {
  const files = await unzip(buf);
  const j = files.find(f => f.name === 'datos.json');
  if (!j) throw new Error('El archivo no es una copia de Mamá Muu');
  const adj = files.filter(f => f.name.startsWith('adjuntos/') && f.name.length > 9).map(f => {
    const name = f.name.slice(9);
    return { name, blob: new Blob([f.data], { type: name.endsWith('.pdf') ? 'application/pdf' : 'image/jpeg' }) };
  });
  await D.restaurar(JSON.parse(dec.decode(j.data)), adj);
}

export function hojas(desde, hasta) {
  const en = f => f >= desde && f <= hasta;
  const cats = Object.fromEntries(S.categoria.map(c => [c.id, c.nombre]));
  const emp = Object.fromEntries(S.empleado.map(e => [e.id, e.nombre]));
  const ord = (a, b) => a.fecha.localeCompare(b.fecha);
  const cierres = [['Fecha', 'Ventas tipo A (IVA incl.)', 'Tipo A %', 'Base A', 'IVA A', 'Ventas tipo B (IVA incl.)', 'Tipo B %', 'Base B', 'IVA B', 'Total ventas', 'Efectivo', 'Tarjeta', 'Delivery', 'Descuadre', 'Notas']];
  for (const c of S.cierre.filter(c => en(c.fecha)).sort(ord)) cierres.push([c.fecha, E(c.ventasA), c.tipoA, E(baseDe(c.ventasA, c.tipoA)), E(ivaDe(c.ventasA, c.tipoA)),
    E(c.ventasB), c.tipoB, E(baseDe(c.ventasB, c.tipoB)), E(ivaDe(c.ventasB, c.tipoB)), E(c.ventasA + c.ventasB), E(c.efectivo), E(c.tarjeta), E(c.delivery),
    E(c.efectivo + c.tarjeta + c.delivery - c.ventasA - c.ventasB), c.notas]);
  const gastos = [['Fecha', 'Proveedor', 'Nº factura', 'Categoría', 'Base', 'IVA %', 'Cuota IVA', 'Total', 'Pagado', 'Foto/PDF', 'Notas']];
  for (const g of S.gasto.filter(g => en(g.fecha)).sort(ord)) gastos.push([g.fecha, g.proveedor, g.numero, cats[g.catId] || '', E(baseDe(g.total, g.tipo)), g.tipo, E(ivaDe(g.total, g.tipo)), E(g.total), g.pagado ? 'Sí' : 'No', g.foto ? 'Sí' : '', g.notas]);
  const m1 = desde.slice(0, 7), m2 = hasta.slice(0, 7);
  const personal = [['Mes', 'Empleado', 'Bruto', 'SS empresa', 'Coste empresa', 'Neto']];
  for (const n of S.nomina.filter(n => n.mes >= m1 && n.mes <= m2).sort((a, b) => a.mes.localeCompare(b.mes))) personal.push([n.mes, emp[n.empleadoId] || '?', E(n.bruto), E(n.ssEmpresa), E(n.bruto + n.ssEmpresa), E(n.neto)]);
  const emitidas = [['Fecha', 'Número', 'Cliente', 'Base', 'IVA %', 'Cuota IVA', 'Total', 'Notas']];
  for (const x of S.emitida.filter(x => en(x.fecha)).sort(ord)) emitidas.push([x.fecha, x.numero, x.cliente, E(baseDe(x.total, x.tipo)), x.tipo, E(ivaDe(x.total, x.tipo)), E(x.total), x.notas]);
  const meses = [['Mes', 'Ventas (base)', 'IVA repercutido', 'Gastos (base)', 'IVA soportado', 'Personal', 'Resultado', 'IVA a ingresar']];
  for (let ym = m1; ym <= m2; ym = addMonths(ym, 1)) {
    const r = resumen(ym + '-01', ultimoDia(ym));
    meses.push([ym, E(r.ventasBase), E(r.ivaRepercutido), E(r.gastosBase), E(r.ivaSoportado), E(r.personal), E(r.resultado), E(r.ivaAIngresar)]);
  }
  const r = resumen(desde, hasta);
  const iva = [['Concepto', 'Tipo %', 'Base', 'Cuota']];
  const suma = (m, k) => Object.values(m).reduce((s, x) => s + x[k], 0);
  for (const [t, v] of Object.entries(r.repercutido).sort((a, b) => a[0] - b[0])) iva.push(['IVA repercutido (ventas)', +t, E(v.base), E(v.cuota)]);
  iva.push(['Total IVA repercutido', '', E(suma(r.repercutido, 'base')), E(r.ivaRepercutido)]);
  for (const [t, v] of Object.entries(r.soportado).sort((a, b) => a[0] - b[0])) iva.push(['IVA soportado (gastos)', +t, E(v.base), E(v.cuota)]);
  iva.push(['Total IVA soportado', '', E(suma(r.soportado, 'base')), E(r.ivaSoportado)]);
  iva.push(['RESULTADO: IVA a ingresar (+) / a compensar (-)', '', '', E(r.ivaAIngresar)]);
  return [{ nombre: 'Resumen IVA', filas: iva }, { nombre: 'Resumen mensual', filas: meses }, { nombre: 'Cierres de caja', filas: cierres },
    { nombre: 'Gastos', filas: gastos }, { nombre: 'Personal', filas: personal }, { nombre: 'Facturas emitidas', filas: emitidas }];
}

export const excel = async (desde, hasta) => new Blob([await xlsx(hojas(desde, hasta))], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });

/** Excel + fotos de facturas del periodo, en un zip. */
export async function paqueteGestoria(desde, hasta) {
  const files = [{ name: `Contabilidad_${desde}_a_${hasta}.xlsx`, data: await xlsx(hojas(desde, hasta)) }];
  const limpio = s => String(s || '').replace(/[^A-Za-z0-9ÁÉÍÓÚÑáéíóúñ _-]/g, '').trim().slice(0, 30);
  const ext = n => n.split('.').pop();
  const en = f => f >= desde && f <= hasta;
  for (const g of S.gasto.filter(g => en(g.fecha) && g.foto)) {
    const b = await D.getAdj(g.foto); if (!b) continue;
    files.push({ name: `facturas_recibidas/${g.fecha}_${limpio(g.proveedor)}_${limpio(g.numero)}_${g.id}.${ext(g.foto)}`, data: new Uint8Array(await b.arrayBuffer()) });
  }
  for (const x of S.emitida.filter(x => en(x.fecha) && x.archivo)) {
    const b = await D.getAdj(x.archivo); if (!b) continue;
    files.push({ name: `facturas_emitidas/${x.fecha}_${limpio(x.numero)}_${limpio(x.cliente)}_${x.id}.${ext(x.archivo)}`, data: new Uint8Array(await b.arrayBuffer()) });
  }
  return zip(files);
}

export const nombreCopia = () => `MamaMuu_copia_${hoy()}.zip`;
