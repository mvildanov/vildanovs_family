import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {layout,ancestors} from '../src/tree.ts';

const archive=JSON.parse(readFileSync(new URL('../public/archive.json',import.meta.url)));
const visible=new Set(archive.people.map(p=>p.id));
const getRoutes=m=>m.edges.filter(e=>e.type==='familyRoute');
const active=m=>Object.fromEntries(getRoutes(m).filter(e=>e.data.active).map(e=>[e.data.familyId,e.data.activeChildIds]));

test('Independent tracks for the Zaytsev and Pospekhov families',()=>{
 const m=layout(archive,visible,'val');
 const routes=getRoutes(m);
 assert.equal(new Set(routes.map(e=>e.data.lane)).size,routes.length);
 assert.deepEqual(active(m),{f2:['val']});
 assert.deepEqual([...ancestors(archive,'val').people].sort(),['valfather','valmother']);
 assert.deepEqual(active(layout(archive,visible,'leo')),{f7:['leo']});
 assert.deepEqual([...ancestors(archive,'leo').people].sort(),['polp','yakp']);
});
test('Maxim has 17 recorded ancestors and only his own ancestral paths',()=>{
 const m=layout(archive,visible,'max');
 assert.equal(m.nodes.filter(n=>n.data.ancestor).length,17);
 assert.deepEqual(active(m),{f1:['zaur'],f2:['val'],f3:['dad'],f4:['polz'],f5:['pavel'],f6:['luda'],f7:['leo'],f8:['mom'],f9:['max']});
 assert.equal(m.nodes.find(n=>n.id==='max-wife').data.ancestor,false);
});
test('Selection never removes people or changes positions',()=>{
 const baseline=layout(archive,visible,'max');
 for(const id of ['val','leo','oleg','max-wife','oleg-daughter','oleg-son']){
  const chosen=layout(archive,visible,id);
  assert.deepEqual(chosen.nodes.map(n=>[n.id,n.position]),baseline.nodes.map(n=>[n.id,n.position]));
  assert.equal(chosen.nodes.filter(n=>n.type==='person').length,39);
 }
 assert.deepEqual(active(layout(archive,visible,'max',false)),{});
});
test('Uncertain links remain uncertain even when highlighted',()=>{
 const m=layout(archive,visible,'val');
 assert.equal(getRoutes(m).find(e=>e.data.familyId==='f2').data.uncertain,true);
});

test('New names and maiden surnames are stored separately',async()=>{
 const {displayName,normalizeSearch}=await import('../src/names.ts');
 const p=id=>archive.people.find(x=>x.id===id);
 assert.equal(p('valbro').name,'Леня Зайцев');
 assert.equal(normalizeSearch('Лёня Зайцев'),normalizeSearch(p('valbro').name));
 assert.equal(displayName(p('valsis1')),'Людмила Ивановна Чередова (Зайцева)');
 assert.equal(displayName(p('valsis2')),'Тамара Ивановна Колоскова (Зайцева)');
 assert.equal(displayName(p('mom')),'Елена Леонидовна Вильданова (Поспехова)');
 assert.equal(displayName(p('val')),'Валентина Ивановна Вильданова (Зайцева)');
 assert.match(displayName(p('luda')),/Зарубина — предположительно/);
 assert.equal(displayName(p('max-wife')),p('max-wife').name);
 assert.equal(archive.revision,4);
});
