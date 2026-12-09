import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { prepararVariables, predecir, procesoAnterior } from '../public/js/modelo.js';
import { filtrarCarreras, toCSV, escapar } from '../public/js/utilidades.js';
const read = async file => JSON.parse(await readFile(new URL(`../public/datos/${file}`,import.meta.url),'utf8'));
const data = await read('historico.json');
const model = await read('modelo.json');
const checks = await read('comprobacion.json');

test('Las versiones de datos y modelo coinciden', () => {
  assert.equal(data.version,1);
  assert.equal(model.dataset_id,data.dataset_id);
  assert.equal(checks.dataset_id,data.dataset_id);
  assert.equal(model.entrenado_hasta,data.ultimo_proceso);
});
test('Los registros agregados conservan el total de la fuente', () => {
  assert.equal(data.resumen.reduce((s,r) => s+r.registros,0),data.total_registros);
  assert.equal(data.carreras.flatMap(c=>c.historial).reduce((s,r)=>s+(r.registros??0),0),data.total_registros);
  assert.equal(new Set(data.carreras.map(c=>c.id)).size,data.carreras.length);
});
test('Los procesos ausentes no se rellenan con cero', () => {
  let missing=0;
  for(const c of data.carreras) for(const r of c.historial) if(!r.observado){
    missing++;
    assert.equal(r.corte_primera,null);
    assert.equal(r.registros,null);
  }
  assert.ok(missing>0);
});
test('No se publican columnas de identificación personal', () => {
  const prohibited=new Set(['apellidos','nombres','dni','codigo','nombre_postulante']);
  const visit=value=>{
    if(Array.isArray(value)) return value.forEach(visit);
    if(value && typeof value==='object') for(const [key,v] of Object.entries(value)){
      assert.ok(!prohibited.has(key)); visit(v);
    }
  };
  visit(data); visit(model); visit(checks);
});
test('Los cortes corresponden a grupos con ingresantes', () => {
  for(const c of data.carreras) for(const r of c.historial){
    if(r.corte_primera!==null) assert.ok(r.ingresantes_primera>0);
    if(r.corte_segunda!==null) assert.ok(r.ingresantes_segunda>0);
  }
});
test('No se fusionan variantes ni sedes por similitud', () => {
  const names=new Set(data.carreras.map(c=>c.etiqueta));
  for(const value of ['ciencia de la computacion','ciencias de la computacion','derecho','derecho - villa rica']) assert.ok(names.has(value));
});
test('Las variables y predicciones de JavaScript coinciden con Python', () => {
  let evaluated=0;
  for(const check of checks.casos){
    const career=data.carreras.find(c=>c.id===check.id);
    assert.ok(career);
    const x=prepararVariables(career.historial,model.proceso_objetivo);
    assert.deepEqual(x,check.x);
    if(x===null){ assert.equal(check.prediccion,null); continue; }
    evaluated++;
    assert.ok(Math.abs(predecir(model,x)-check.prediccion)<1e-8);
  }
  assert.ok(evaluated>0);
});
test('No se usan el puntaje ni los conteos del proceso objetivo', () => {
  const career=data.carreras.find(c=>prepararVariables(c.historial,model.evaluacion.proceso_prueba)!==null);
  const history=structuredClone(career.historial);
  const before=prepararVariables(history,model.evaluacion.proceso_prueba);
  const row=history.find(r=>r.proceso===model.evaluacion.proceso_prueba);
  row.corte_primera=999999; row.ingresantes_primera=999999; row.examenes_validos=999999;
  assert.deepEqual(prepararVariables(history,model.evaluacion.proceso_prueba),before);
});
test('Un hueco en el proceso inmediatamente anterior impide predecir', () => {
  const career=data.carreras.find(c=>prepararVariables(c.historial,model.proceso_objetivo)!==null);
  const incomplete=career.historial.filter(r=>r.proceso!==procesoAnterior(model.proceso_objetivo));
  assert.equal(prepararVariables(incomplete,model.proceso_objetivo),null);
});
test('La evaluación reserva el último proceso completo', () => {
  assert.equal(model.evaluacion.proceso_prueba,data.ultimo_proceso);
  for(const period of model.evaluacion.procesos_entrenamiento) assert.ok(period<model.evaluacion.proceso_prueba);
  assert.equal(model.evaluacion.detalle.length,model.evaluacion.filas_prueba);
  const rows=model.evaluacion.detalle;
  const mae=rows.reduce((s,r)=>s+Math.abs(r.real-r.estimado),0)/rows.length;
  assert.ok(Math.abs(mae-model.evaluacion.mae_modelo)<1e-8);
});
test('Buscar con tilde encuentra una etiqueta sin tilde', () => {
  assert.ok(filtrarCarreras(data.carreras,'ingeniería de sistemas').some(c=>c.etiqueta==='ingenieria de sistemas'));
  assert.equal(filtrarCarreras(data.carreras,'zzzz-no-existe').length,0);
});
test('Las funciones de formato escapan los caracteres especiales', () => {
  assert.equal(escapar('<script>'), '&lt;script&gt;');
  assert.ok(toCSV(['nombre'],[['educación "especial", sede']]).includes('"educación ""especial"", sede"'));
});
test('La transición de procesos respeta el año', () => {
  assert.equal(procesoAnterior('2026_1'),'2025_2');
  assert.equal(procesoAnterior('2025_2'),'2025_1');
  assert.throws(()=>procesoAnterior('2026-III'));
});
test('Entradas incompletas no producen predicciones silenciosas', () => {
  assert.throws(()=>predecir(model,null));
  assert.throws(()=>predecir(model,[1,2]));
});
