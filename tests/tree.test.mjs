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
 assert.deepEqual(active(m),{f2:['val'],f17:['valmother'],f23:['valfather']});
 assert.deepEqual([...ancestors(archive,'val').people].sort(),['ivan-common-parent','lidia-father','lidia-mother','valfather','valmother']);
 assert.deepEqual(active(layout(archive,visible,'leo')),{f7:['leo']});
 assert.deepEqual([...ancestors(archive,'leo').people].sort(),['polp','yakp']);
});
test('Maxim has 26 recorded and proposed ancestors and only his own ancestral paths',()=>{
 const m=layout(archive,visible,'max');
 assert.equal(m.nodes.filter(n=>n.data.ancestor).length,26);
 assert.deepEqual(active(m),{f1:['zaur'],f2:['val'],f3:['dad'],f4:['polz'],f5:['pavel'],f6:['luda'],f7:['leo'],f8:['mom'],f9:['max'],f15:['naz'],f16:['gayan'],f17:['valmother'],f23:['valfather'],f27:['ancestral-sagadi'],f28:['ancestral-uildan'],f30:['fazly']});
 assert.equal(m.nodes.find(n=>n.id==='max-wife').data.ancestor,false);
});
test('Selection never removes people or changes positions',()=>{
 const baseline=layout(archive,visible,'max');
 for(const id of ['val','leo','oleg','max-wife','oleg-daughter','oleg-son']){
  const chosen=layout(archive,visible,id);
  assert.deepEqual(chosen.nodes.map(n=>[n.id,n.position]),baseline.nodes.map(n=>[n.id,n.position]));
  assert.equal(chosen.nodes.filter(n=>n.type==='person').length,125);
 }
 assert.deepEqual(active(layout(archive,visible,'max',false)),{});
});
test('Uncertain links remain uncertain even when highlighted',()=>{
 const m=layout(archive,visible,'leo');
 assert.equal(getRoutes(m).find(e=>e.data.familyId==='f7').data.uncertain,true);
 assert.equal(getRoutes(layout(archive,visible,'val')).find(e=>e.data.familyId==='f2').data.uncertain,false);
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
 assert.equal(displayName(p('luda')),'Людмила Павловна Поспехова (Зарубина)');
 assert.equal(displayName(p('max-wife')),'Екатерина Андреевна Вильданова (Лоскутова)');
 assert.equal(archive.revision,17);
});

test('New family members have correct parentage and no duplicate Ada',()=>{
 const p=id=>archive.people.find(x=>x.id===id);
 const fam=id=>archive.families.find(f=>f.id===id);
 assert.equal(p('rav').birth,'15.06.1923');
 assert.equal(p('rav').death,'31.08.1943');
 assert.equal(p('ada').name,'Ада Нажиповна Вильданова');
 assert.equal(archive.people.filter(p=>p.name.startsWith('Ада ')).length,1);
 assert.equal(archive.people.filter(p=>p.name.startsWith('Неизвестный ребёнок')).length,0);
 assert.equal(fam('f1').children.length,5);
 assert.deepEqual(fam('f8').children,['mom','igor']);
 assert.deepEqual(fam('f14').children,['igor-daughter']);
 assert.equal(p('igor-wife').birth,'06.06.1969');
 assert.equal(p('igor-daughter').birth,'03.08.1991');
 assert.deepEqual(fam('f13').children,['ruslan']);
 assert.equal(fam('f13').former,true);
 assert.ok(fam('f11').children.includes('milena'));
 assert.equal(p('milena').deceased,true);
 assert.equal(p('milena').death,'');
 assert.deepEqual(ancestors(archive,'ruslan').people.has('oleg-wife'),false);
 assert.equal(ancestors(archive,'ruslan').people.has('oleg-first-wife'),true);
 assert.equal(ancestors(archive,'milena').people.has('oleg-wife'),true);
 assert.equal(ancestors(archive,'milena').people.has('oleg-first-wife'),false);
});
test('Both marriages have separate adjacent unions and paths',()=>{
 const m=layout(archive,visible,'ruslan');
 const x=id=>m.nodes.find(n=>n.id===id).position.x;
 assert.ok(x('oleg-first-wife')<x('oleg')&&x('oleg')<x('oleg-wife'));
 assert.equal(x('oleg')-x('oleg-first-wife'),x('oleg-wife')-x('oleg'));
 assert.ok(x('union-f13')<x('oleg')&&x('union-f11')>x('oleg'));
 assert.equal(active(m).f13[0],'ruslan');
 assert.equal(active(m).f11,undefined);
});

test('Parent alignment separates main branches and marks remaining crossings with gaps',()=>{
 const m=layout(archive,visible,'max');
 const routes=getRoutes(m).map(e=>({
  ...e.data,y:m.nodes.find(n=>n.id===e.target).position.y,
  min:Math.min(e.data.sourceX,...e.data.childXs),max:Math.max(e.data.sourceX,...e.data.childXs)
 }));
 const f1=routes.find(r=>r.familyId==='f1'),f2=routes.find(r=>r.familyId==='f2');
 assert.ok(f1.max<f2.min,'Zaur and Valentina families must have disjoint horizontal ranges');
 let crossings=0;
 // Extended branches add crossings; all must remain explicitly separated,
 // never interpreted as family junctions. Keep a bounded crossing budget.
 const gapAt=(route,x)=>assert.ok(route.normal.includes('L '+(x-8)+' '+route.lane+' M '+(x+8)+' '+route.lane),route.familyId+' must have gap at '+x);
 for(const a of routes)for(const b of routes)if(a.y===b.y&&a.lane<b.lane){
  if(b.sourceX>a.min&&b.sourceX<a.max){crossings++;gapAt(a,b.sourceX);}
  for(const x of a.childXs.filter(x=>x>b.min&&x<b.max)){crossings++;gapAt(b,x);}
 }
 assert.ok(crossings<=9,'At most nine separated crossings in the enlarged full tree');
 const p=id=>archive.people.find(p=>p.id===id);
 assert.equal(p('igor').birth,'29.10.1969');
 assert.equal(p('igor-daughter').name,'Наталья Игоревна Поспехова');
 assert.equal(p('igor-daughter').birth,'03.08.1991');
});

test('Viktor has the requested years without invented exact dates',()=>{
 const v=archive.people.find(p=>p.id==='vic');
 assert.equal(v.birth,'1926');
 assert.equal(v.death,'1943');
});

test('Exact life dates of Leonid and Lyudmila',()=>{
 const p=id=>archive.people.find(p=>p.id===id);
 assert.equal(p('leo').birth,'06.04.1937');
 assert.equal(p('leo').death,'17.06.1992');
 assert.equal(p('luda').birth,'30.01.1937');
 assert.equal(p('luda').death,'23.04.2024');
});

test('Bidirectional lineage highlights only blood descendants',async()=>{
 const {lineage}=await import('../src/kinship.ts');
 const d=lineage(archive,'val','down');
 assert.deepEqual([...d.people].sort(),['dad','max','milena','oleg','oleg-daughter','oleg-son','ruslan'].sort());
 assert.ok(!d.people.has('oleg-wife')&&!d.people.has('oleg-first-wife'));
 const m=layout(archive,visible,'val','both');
 assert.equal(m.nodes.filter(n=>n.data.ancestor).length,5);
 assert.equal(m.nodes.filter(n=>n.data.descendant).length,7);
 assert.equal(getRoutes(m).find(e=>e.data.familyId==='f2').data.color,'#145a94');
 assert.equal(getRoutes(m).find(e=>e.data.familyId==='f13').data.color,'#27834e');
 assert.equal(layout(archive,visible,'val','down').nodes.filter(n=>n.data.ancestor).length,0);
 assert.equal(layout(archive,visible,'val','off').edges.filter(e=>e.data?.active).length,0);
});
test('Relationship calculator distinguishes full, half, direct, cousin and spouse relationships',async()=>{
 const {relationship}=await import('../src/kinship.ts');
 const r=(from,to)=>relationship(archive,from,to);
 assert.equal(r('max','igor-daughter').label,'Двоюродная сестра');
 assert.deepEqual(r('max','igor-daughter').common.sort(),['leo','luda']);
 assert.equal(r('igor-daughter','max').label,'Двоюродный брат');
 assert.equal(r('max','zaur').label,'Дедушка');
 assert.equal(r('val','max').label,'Внук');
 assert.equal(r('max','rav').label,'Двоюродный дедушка');
 assert.equal(r('ruslan','milena').label,'Неполнородная сестра');
 assert.equal(r('ruslan','milena').common[0],'oleg');
 assert.equal(r('milena','oleg-daughter').label,'Сестра');
 assert.equal(r('max','max-wife').label,'Супруга');
 assert.equal(r('oleg','oleg-first-wife').label,'Бывшая супруга');
 assert.equal(r('max','oleg-first-wife').kind,'marriage');
 assert.ok(r('max','yakp').uncertain);
 assert.equal(r('max','max').kind,'self');
 const compare=r('max','igor-daughter');
 const m=layout(archive,visible,'igor-daughter','both',compare);
 assert.equal(m.nodes.filter(n=>n.data.related).length,6);
 assert.equal(m.nodes.filter(n=>n.data.common).length,2);
 assert.ok(!m.nodes.find(n=>n.id==='dad').data.related);
 assert.deepEqual([...compare.trace.people].sort(),['max','mom','leo','luda','igor','igor-daughter'].sort());
 const solo=layout(archive,compare.trace.people,'igor-daughter','both',compare);
 assert.equal(solo.nodes.filter(n=>n.type==='person').length,6);
 assert.ok(solo.edges.some(e=>e.type==='familyRoute'&&e.data.color==='#7445a3'));
});


test('Interview updates: verified links, unknown fields and partial dates',async()=>{
 const p=id=>archive.people.find(x=>x.id===id),f=id=>archive.families.find(x=>x.id===id);
 assert.equal(archive.people.length,125);assert.equal(archive.families.length,50);
 assert.equal(p('naz').birth,'02.02.1899');assert.equal(p('naz').death,'05.1980');
 assert.equal(p('gayan').name,'Гаян Зариповна Латыпова');
 assert.equal(p('gayan').maiden,'');
 assert.deepEqual(f('f15').children,['naz','mukarame']);
 assert.deepEqual(f('f16').children,['gayan','gayan-sister']);
 assert.deepEqual(f('f1').children,['rav','unknown0','ada','muhammat','zaur']);
 assert.equal(p('muhammat').birth,'');assert.equal(p('muhammat').death,'');assert.equal(p('muhammat').deceased,true);
 assert.deepEqual(f('f18').children,['ada-salavat','ada-rano']);
 assert.deepEqual(f('f19').children,['lilia-yulia','lilia-ravil','lilia-zemfira','lilia-zulfiya']);
 assert.deepEqual(f('f20').children,['yulia-alisher','yulia-bakhtior','yulia-ikhtior']);
 assert.deepEqual(f('f2').children,['val-maria','val-galina','val-nina','val','valsis1','valsis2','valbro']);
 assert.deepEqual(f('f17').children,['valmother','lidia-fedor','lidia-anatoly','lidia-valentina','lidia-tamara']);
 assert.equal(p('valmother').deceased,true);assert.equal(p('valmother').death,'1985–1986');
 assert.equal(p('valfather').name,'Иван Клементьевич Зайцев');
 assert.equal(p('valmother').maiden,'Строгонова');assert.equal(p('val-maria').birth,'23.07.1931');assert.equal(p('valsis2').birth,'24.08.1949');
 assert.equal(f('f3').marriageDate,'04.02.1965');
 assert.equal(p('lilia-ravil').birth,'01.04.1948');assert.ok(p('rav').id!==p('lilia-ravil').id);
 assert.ok(!archive.people.some(p=>/Джигангир|Гатаулла|Загафарон/.test(p.name)));
 assert.ok(p('naz').sources.some(s=>s.includes('26.12.2026')));
 const {relationship}=await import('../src/kinship.ts');
 assert.equal(relationship(archive,'max','fazly').label,'Прапрадедушка');
 assert.equal(relationship(archive,'max','lilia-ravil').label,'Двоюродный дядя');
 assert.equal(relationship(archive,'max','yulia-alisher').label,'Троюродный брат');
 assert.equal(relationship(archive,'max','val-maria').label,'Двоюродная бабушка');
});
test('Dataset contains no dangling IDs, duplicated children or reversed generations',()=>{
 const p=new Map(archive.people.map(p=>[p.id,p]));
 assert.equal(p.size,archive.people.length);
 assert.equal(new Set(archive.families.map(f=>f.id)).size,archive.families.length);
 for(const f of archive.families){
  const ids=[...f.partners,...f.children];
  assert.equal(new Set(ids).size,ids.length);
  assert.ok(ids.every(id=>p.has(id)));
  assert.ok(f.partners.length>=1&&f.partners.length<=2);
  assert.ok(f.partners.every(id=>p.get(id).gen===p.get(f.partners[0]).gen));
  assert.ok(f.children.every(id=>p.get(id).gen>p.get(f.partners[0]).gen));
 }
 for(const id of p.keys()) assert.ok(archive.families.some(f=>[...f.partners,...f.children].includes(id)));
});
test('GEDCOM keeps month-only dates and marriage without invented days',async()=>{
 const {gedcom}=await import('../src/gedcom.ts');
 const output=gedcom(archive);
 assert.match(output,/2 DATE MAY 1980/);
 assert.match(output,/2 DATE 23 JUL 1931/);
 assert.match(output,/2 DATE 24 AUG 1949/);
 assert.match(output,/1 MARR\r\n2 DATE 04 FEB 1965\r\n2 PLAC Судилово/);
});


test('Second interview preserves names, marriages, the five-child confirmation and uncertain ancestry',async()=>{
 const p=id=>archive.people.find(x=>x.id===id),f=id=>archive.families.find(x=>x.id===id);
 assert.equal(p('fazly').name,'Фазлы Вильданов');
 assert.deepEqual(f('f15').partners,['fazly','naz-mother']);
 assert.deepEqual(f('f21').partners,['mukarame-husband','mukarame']);
 assert.equal(p('gayan').place,'Златоуст');assert.equal(p('gayan-mother').status,'требует уточнения');assert.equal(f('f16').uncertain,false);
 assert.equal(p('gayan-sister').maiden,'Латыпова');
 assert.equal(p('gabitov-rafkat').birth,'04.01.1917');assert.equal(p('gabitov-rafkat').death,'25.01.1988');
 assert.ok(p('gabitov-rafkat').sources.includes('https://kray.chelib.ru/persons/lvov-mikhail-davydovich'));
 assert.deepEqual(f('f22').children,['gabitov-rashid','gabitov-rafkat']);
 assert.equal(f('f1').children.length,5);assert.match(f('f1').note,/ровно пятеро/);
 assert.deepEqual(f('f18').partners,['ada-husband','ada']);assert.deepEqual(f('f19').partners,['lilia-husband','unknown0']);
 assert.equal(p('ada-rano').name,'Рано Ашуровна Пирова');assert.equal(p('ada-rano').maiden,'Ахмедова');assert.doesNotMatch(p('ada-rano').bio,/ул\.|кв\.|Мушфики|Коваля/);
 assert.equal(p('lilia-yulia').name,'Юлия Назибовна Рахманкулова');assert.equal(p('lilia-yulia').maiden,'Бакиева');
 assert.equal(p('lilia-zemfira').name,'Земфира Назибовна Соловьева');assert.equal(p('lilia-zulfiya').name,'Зульфия Нажибовна Горностаева');
 assert.match(p('zaur').bio,/28121/);assert.doesNotMatch(p('zaur').bio,/128121/);assert.match(p('zaur').bio,/майора/);
 assert.equal(p('valmother').birth,'1912');assert.equal(p('valmother').death,'1985–1986');
 assert.deepEqual(f('f17').partners,['lidia-father','lidia-mother']);assert.equal(p('lidia-mother').name,'Мария Строгонова');
 const {relationship}=await import('../src/kinship.ts');
 assert.equal(relationship(archive,'naz','mukarame').label,'Сестра');
 assert.equal(relationship(archive,'zaur','gabitov-rafkat').label,'Двоюродный брат');
 assert.equal(relationship(archive,'zaur','gabitov-rafkat').uncertain,false);
 assert.equal(relationship(archive,'val','lidia-fedor').label,'Дядя');
 assert.equal(relationship(archive,'val','ivan-sister').label,'Тётя');
});

test('Gabdelakhat is confirmed through Fazly, not assigned to Nazhip’s mother',async()=>{
 const {relationship}=await import('../src/kinship.ts');
 const p=id=>archive.people.find(x=>x.id===id),f=id=>archive.families.find(x=>x.id===id);
 assert.equal(p('gabdelakhat').status,'подтверждено семейной книгой');
 assert.equal(p('gabdelakhat').birth,'06.02.1879');assert.equal(p('gabdelakhat').death,'09.02.1954');
 assert.deepEqual(f('f24').partners,['fazly']);
 assert.deepEqual(f('f24').children,['gabdelakhat','fazly-marziya']);
 assert.equal(f('f24').uncertain,false);
 assert.deepEqual(f('f15').children,['naz','mukarame']);
 assert.equal(relationship(archive,'naz','gabdelakhat').uncertain,false);
 assert.deepEqual(relationship(archive,'naz','gabdelakhat').common,['fazly']);
 assert.equal(relationship(archive,'zaur','gabdelakhat').label,'Дядя');
 assert.equal(relationship(archive,'zaur','gabdelakhat').uncertain,false);
 const m=layout(archive,visible,'gabdelakhat','both');
 assert.equal(getRoutes(m).find(e=>e.data.familyId==='f24').data.uncertain,false);
 assert.ok(!ancestors(archive,'gabdelakhat').people.has('naz-mother'));
 assert.equal(relationship(archive,'naz','mukarame').uncertain,false);
 assert.equal(relationship(archive,'max','fazly').uncertain,false);
});

test('Gabdelakhat has four named sons without invented biological parentage or exact birthdays',async()=>{
 const {relationship}=await import('../src/kinship.ts');const {gedcom}=await import('../src/gedcom.ts');
 const p=id=>archive.people.find(x=>x.id===id),f=archive.families.find(x=>x.id==='f25');
 assert.equal(f.uncertain,false);assert.equal(f.parentageUnknown,true);
 assert.equal(f.children.length,4);
 assert.deepEqual(f.children.map(id=>p(id).birth),['1923–1924','1925–1926','1928–1929','']);
 assert.equal(p('gabdelakhat-wife').birth,'1894–1895');
 assert.equal(relationship(archive,'gabdelakhat','gabdelakhat-wife').label,'Супруга');
 assert.equal(relationship(archive,'gabdelakhat','gabdelakhat-wife').uncertain,false);
 for(const id of f.children){
  const r=relationship(archive,'max',id);
  assert.equal(r.kind,'family');assert.equal(r.uncertain,true);
  assert.deepEqual(r.common,[]);
  assert.ok(r.trace.people.has(id));
 }
 const m=layout(archive,visible,'gabdelakhat','both');
 assert.equal(getRoutes(m).find(e=>e.data.familyId==='f25').data.uncertain,true);
 assert.match(gedcom(archive),/2 NOTE Тип родства не установлен: родной или приёмный ребёнок/);
 assert.match(gedcom(archive),/2 STAT challenged\r\n2 NOTE Родство предварительное/);
});

test('Third interview: confirmed Gabitov family, preserved uncertainty of older lineage',async()=>{
 const p=id=>archive.people.find(x=>x.id===id),f=id=>archive.families.find(x=>x.id===id);
 const {relationship}=await import('../src/kinship.ts');
 assert.equal(p('gayan').name,'Гаян Зариповна Латыпова');
 assert.match(p('zaur').bio,/дарственными надписями Зауру и его матери Гаян/);
 assert.match(p('gabitov-rafkat').bio,/четверых детей/);
 assert.deepEqual(f('f26').partners,['gabitov-rashid','gabitov-zagafran']);
 assert.deepEqual(f('f26').children,['gabitov-niyaz','gabitov-zemfira']);
 assert.equal(relationship(archive,'zaur','gabitov-rafkat').label,'Двоюродный брат');
 assert.equal(relationship(archive,'zaur','gabitov-rafkat').uncertain,false);
 assert.equal(p('gayan-mother').sex,'U');
 assert.match(p('gayan-mother').bio,/возможно, это мать Гаян и Минжиган/);
 assert.equal(p('fazly').birth,'');
 assert.equal(p('ancestral-uildan').birth,'1806');
 assert.equal(p('ancestral-uildan').gen+1,p('fazly').gen);
 assert.deepEqual(f('f30').children,['fazly']);
 assert.equal(f('f30').uncertain,true);
 assert.equal(relationship(archive,'max','ancestral-uildan').uncertain,true);
 assert.equal(relationship(archive,'max','ancestral-maksut').uncertain,true);
 const m=layout(archive,visible,'max');
 for(const id of ['f27','f28','f29','f30'])assert.equal(getRoutes(m).find(e=>e.data.familyId===id).data.uncertain,true);
 assert.match(p('mukarame-husband').bio,/10\.10\.1955/);
 assert.equal(p('mukarame-husband').birth,'16.08.1892');
 assert.ok(archive.people.every(p=>p.gen>=0));
});

test('The Iksanova family book confirms Fazly and his children, with source page references',async()=>{
 const {relationship}=await import('../src/kinship.ts');
 const p=id=>archive.people.find(p=>p.id===id),f=id=>archive.families.find(f=>f.id===id);
 assert.equal(p('fazly').status,'подтверждено семейной книгой');
 assert.match(p('fazly').bio,/старшиной деревни/);
 assert.match(p('fazly').bio,/более десяти/);
 assert.equal(p('fazly').birth,'');assert.equal(f('f30').uncertain,true);
 assert.equal(p('mukarame').maiden,'Вильданова');
 assert.equal(p('mukarame').birth,'1895');
 assert.equal(p('mukarame').death,'26.06.1989');
 assert.match(p('mukarame').bio,/18\.05\.1895/);
 assert.equal(p('mukarame-husband').death,'09.09.1964');
 assert.equal(f('f21').marriageDate,'1922');
 assert.deepEqual(f('f21').children,['kutluyar-alfred']);
 assert.ok(!ancestors(archive,'kutluyar-khalif').people.has('mukarame'));
 assert.equal(relationship(archive,'zaur','kutluyar-alfred').label,'Двоюродный брат');
 assert.equal(relationship(archive,'dad','iksanova-gulnara').label,'Троюродная сестра');
 assert.equal(relationship(archive,'max','iksanova-gulnara').label,'Троюродная тётя');
 assert.equal(relationship(archive,'max','iksanov-timur').label,'Четвероюродный брат');
 assert.equal(relationship(archive,'max','iksanov-timur').uncertain,false);
 assert.equal(relationship(archive,'max','kutluyar-khalif').kind,'marriage');
 assert.deepEqual(f('f36').partners,['gabdelakhat']);
 assert.equal(relationship(archive,'max','gabdelakhat-nailya').kind,'blood');
 assert.ok(p('gabdelakhat').sources.some(s=>s.includes('205–207')));
 assert.ok(p('mukarame').sources.some(s=>s.includes('Память преодолевает время')));
 assert.deepEqual(f('f40').children,['akhmerova-flyura','akhmerov-firzant']);
 assert.ok(!ancestors(archive,'akhmerov-frid').people.has('akhmerova-taskira'));
 assert.equal(relationship(archive,'zaur','gabitov-rafkat').label,'Двоюродный брат');
});

test('Zaytsev family expansion preserves existing Natasha, exact maternal lines and unknown dates',async()=>{
 const p=id=>archive.people.find(x=>x.id===id),f=id=>archive.families.find(x=>x.id===id);
 const {relationship}=await import('../src/kinship.ts');
 const {displayName}=await import('../src/names.ts');
 assert.equal(p('cheredova-natasha').name,'Наталья Викторовна Данилова');
 assert.equal(displayName(p('cheredova-natasha')),'Наталья Викторовна Данилова (Чередова)');
 assert.ok(p('cheredova-natasha').sources.some(s=>s.includes('с. 207')));
 assert.equal(archive.people.filter(p=>/Наташа \(дочь Людмилы|Наталья Викторовна Данилова/.test(p.name)).length,1);
 assert.deepEqual(f('f44').children,['cheredova-natasha','cheredova-irina']);
 const expected={
  f45:['val-maria','cheprakova-alexey','cheprakova-vladimir'],
  f46:['val-galina','sadovnikova-ludmila','sadovnikova-elena'],
  f47:['val-nina','kozlova-galina','kozlov-ivan'],
  f48:['cheredova-natasha','cheredova-alena','danilov-mikhail'],
  f49:['cheredova-irina','belova-lubov','belova-anastasia'],
  f50:['valsis2','koloskov-alexander'],
 };
 for(const [id,[parent,...children]] of Object.entries(expected)){
  assert.deepEqual(f(id).partners,[parent]);
  assert.deepEqual(f(id).children,children);
  for(const child of children){assert.equal(p(child).birth,'');assert.ok(ancestors(archive,child).people.has(parent));}
 }
 assert.equal(p('kozlova-galina').deceased,true);
 assert.equal(p('kozlova-galina').death,'2020–2021');
 assert.equal(relationship(archive,'max','cheredova-irina').label,'Двоюродная тётя');
 assert.equal(relationship(archive,'max','cheredova-alena').label,'Троюродная сестра');
 assert.equal(relationship(archive,'max','koloskov-alexander').label,'Двоюродный дядя');
 assert.equal(relationship(archive,'val','cheredova-alena').label,'Внучатая племянница');
});

test('Gayan exact birthday and approximate month range survive GEDCOM export',async()=>{
 const {gedcom}=await import('../src/gedcom.ts');
 const p=archive.people.find(x=>x.id==='gayan');
 assert.equal(p.birth,'05.01.1905');
 assert.equal(p.death,'05–06.1989');
 assert.equal(p.deceased,true);
 assert.match(gedcom(archive),/2 DATE 05 JAN 1905/);
 assert.match(gedcom(archive),/2 DATE BET MAY 1989 AND JUN 1989/);
});


test('Corrected family dates and Gayan spelling survive the archive and GEDCOM export',async()=>{
 const p=id=>archive.people.find(x=>x.id===id);
 const {gedcom}=await import('../src/gedcom.ts');
 assert.equal(p('gayan').name,'Гаян Зариповна Латыпова');
 assert.equal(p('val-maria').birth,'23.07.1931');
 assert.equal(p('valsis2').birth,'24.08.1949');
 const g=gedcom(archive);
 assert.match(g,/2 DATE 23 JUL 1931/);
 assert.match(g,/2 DATE 24 AUG 1949/);
 assert.match(g,/Гаян/);
 assert.ok(!JSON.stringify(archive).includes('Гай'+'ан'));
});

test('Ivan Zaytsev origin remains an explicitly unconfirmed hypothesis',()=>{
 const p=archive.people.find(x=>x.id==='valfather');
 assert.equal(p.place,'');
 assert.match(p.bio,/Демидово/);
 assert.match(p.bio,/документально не подтверждены/);
 assert.ok(p.sources.some(s=>s.includes('27.12.2026')&&s.includes('гипотеза')));
});

test('Alexandra is recorded as younger than Ivan without inventing dates or birthplaces',()=>{
 const p=id=>archive.people.find(x=>x.id===id);
 assert.match(p('ivan-sister').bio,/Младшая сестра/);
 assert.match(p('ivan-sister').bio,/Помогалово/);
 assert.equal(p('ivan-sister').birth,'');
 assert.equal(p('ivan-sister').place,'');
 assert.equal(p('valfather').place,'');
 assert.match(p('valfather').bio,/Владимирской церкви/);
 assert.ok(p('ivan-sister').sources.some(s=>s.includes('27.12.2026')));
});
