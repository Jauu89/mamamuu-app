import { S } from './db.js';
import { baseDe } from './util.js';

/** Totales de un periodo (desde/hasta en formato AAAA-MM-DD). Importes en céntimos. */
export function resumen(desde, hasta) {
  const rep = {}, sop = {};
  const add = (m, bruto, tipo) => { const b = baseDe(bruto, tipo); const t = m[tipo] || (m[tipo] = { base: 0, cuota: 0 }); t.base += b; t.cuota += bruto - b; };
  let ventasTotal = 0, descuadre = 0, numCierres = 0;
  const en = f => f >= desde && f <= hasta;
  for (const c of S.cierre) if (en(c.fecha)) {
    numCierres++;
    if (c.ventasA) add(rep, c.ventasA, c.tipoA);
    if (c.ventasB) add(rep, c.ventasB, c.tipoB);
    ventasTotal += c.ventasA + c.ventasB;
    descuadre += c.efectivo + c.tarjeta + c.delivery - c.ventasA - c.ventasB;
  }
  for (const e of S.emitida) if (en(e.fecha)) { add(rep, e.total, e.tipo); ventasTotal += e.total; }
  const cats = Object.fromEntries(S.categoria.map(c => [c.id, c]));
  let gastosBase = 0, gastosTotal = 0, materiaPrima = 0; const porCat = {};
  for (const g of S.gasto) if (en(g.fecha)) {
    add(sop, g.total, g.tipo);
    const b = baseDe(g.total, g.tipo);
    gastosBase += b; gastosTotal += g.total;
    const c = cats[g.catId]; if (c?.materia) materiaPrima += b;
    const n = c?.nombre || 'Sin categoría'; porCat[n] = (porCat[n] || 0) + b;
  }
  const m1 = desde.slice(0, 7), m2 = hasta.slice(0, 7);
  const personal = S.nomina.filter(n => n.mes >= m1 && n.mes <= m2).reduce((s, n) => s + n.bruto + n.ssEmpresa, 0);
  const suma = (m, k) => Object.values(m).reduce((s, x) => s + x[k], 0);
  const ventasBase = suma(rep, 'base');
  const ivaRepercutido = suma(rep, 'cuota'), ivaSoportado = suma(sop, 'cuota');
  return {
    ventasBase, ventasTotal, repercutido: rep, soportado: sop, gastosBase, gastosTotal, personal, materiaPrima,
    porCategoria: Object.entries(porCat).sort((a, b) => b[1] - a[1]), descuadre, numCierres,
    ivaRepercutido, ivaSoportado, ivaAIngresar: ivaRepercutido - ivaSoportado,
    resultado: ventasBase - gastosBase - personal,
    foodCost: ventasBase > 0 ? materiaPrima * 100 / ventasBase : null,
  };
}
