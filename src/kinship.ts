import type {Archive,Person,Family} from './types';

export type Step={from:string;to:string;family:string;kind:'up'|'down'|'spouse'};
export type Trace={people:Set<string>;families:Map<string,Set<string>>;partners:Map<string,Set<string>>};
export type Relation={label:string;kind:'blood'|'marriage'|'family'|'self'|'unknown';common:string[];steps:Step[];trace:Trace;uncertain:boolean;detail:string};
export const emptyTrace=():Trace=>({people:new Set(),families:new Map(),partners:new Map()});
function add(map:Map<string,Set<string>>,key:string,value:string){if(!map.has(key))map.set(key,new Set());map.get(key)!.add(value);}
function stepTrace(t:Trace,s:Step){
 t.people.add(s.from);t.people.add(s.to);
 if(s.kind==='spouse'){add(t.partners,s.family,s.from);add(t.partners,s.family,s.to);}
 else{add(t.families,s.family,s.kind==='up'?s.from:s.to);add(t.partners,s.family,s.kind==='up'?s.to:s.from);}
}
function adjacent(a:Archive,id:string,mode:'up'|'down'|'all'):Step[]{
 const out:Step[]=[];
 for(const f of a.families){
  if(mode!=='down'&&f.children.includes(id))for(const p of f.partners)out.push({from:id,to:p,family:f.id,kind:'up'});
  if(f.partners.includes(id)){
   if(mode!=='up')for(const c of f.children)out.push({from:id,to:c,family:f.id,kind:'down'});
   if(mode==='all')for(const p of f.partners)if(p!==id)out.push({from:id,to:p,family:f.id,kind:'spouse'});
  }
 }
 return out;
}
export function lineage(a:Archive,id:string,mode:'up'|'down'):Trace{
 const t=emptyTrace(),visited=new Set<string>(),queue=[id];
 while(queue.length){const p=queue.shift()!;if(visited.has(p))continue;visited.add(p);for(const s of adjacent(a,p,mode)){stepTrace(t,s);if(!visited.has(s.to))queue.push(s.to);}}
 t.people.delete(id);return t;
}
function routes(a:Archive,id:string,mode:'up'|'all'){
 const paths=new Map<string,Step[]>([[id,[]]]),queue=[id];
 while(queue.length){const p=queue.shift()!;for(const s of adjacent(a,p,mode))if(!paths.has(s.to)){paths.set(s.to,[...paths.get(p)!,s]);queue.push(s.to);}}
 return paths;
}
const flip=(s:Step):Step=>({from:s.to,to:s.from,family:s.family,kind:s.kind==='up'?'down':s.kind==='down'?'up':'spouse'});
const gender=(p:Person|undefined,m:string,f:string,u:string)=>p?.sex==='M'?m:p?.sex==='F'?f:u;
const degree=(n:number)=>['','', 'Двоюродный','Троюродный','Четвероюродный','Пятиюродный','Шестиюродный','Семиюродный','Восьмиюродный'][n]||n+'-юродный';
const lower=(s:string)=>s.toLocaleLowerCase('ru');
function direct(p:Person|undefined,n:number,up:boolean){
 if(n===1)return up?gender(p,'Отец','Мать','Родитель'):gender(p,'Сын','Дочь','Ребёнок');
 const word=up?gender(p,'дедушка','бабушка','предок'):gender(p,'внук','внучка','потомок');
 const prefix='пра'.repeat(Math.max(0,n-2));
 return (prefix+word)[0].toUpperCase()+(prefix+word).slice(1);
}
function bloodLabel(a:Archive,from:string,to:string,x:number,y:number,common:string[]){
 const p=a.people.find(p=>p.id===to);
 if(x===0)return direct(p,y,false);
 if(y===0)return direct(p,x,true);
 if(x===1&&y===1){
  const parents=(id:string)=>new Set(a.families.filter(f=>f.children.includes(id)).flatMap(f=>f.partners));
  const pa=parents(from),pb=parents(to);
  const half=common.length===1&&pa.size>=2&&pb.size>=2;
  return half?gender(p,'Неполнородный брат','Неполнородная сестра','Неполнородный родственник'):gender(p,'Брат','Сестра','Брат / сестра')+(common.length===1?' (один известный общий родитель)':'');
 }
 if(x===2&&y===1)return gender(p,'Дядя','Тётя','Дядя / тётя');
 if(x===1&&y===2)return gender(p,'Племянник','Племянница','Племянник / племянница');
 if(x>2&&y===1){const n=x-2;return gender(p,('Двоюродный '+lower(direct(p,n+1,true))),('Двоюродная '+lower(direct(p,n+1,true))),'Боковой предок');}
 if(x===1&&y>2)return gender(p,'Внучатый племянник','Внучатая племянница','Боковой потомок')+(y>3?' (поколений: '+(y-1)+')':'');
 if(x===y){const word=degree(x);return gender(p,word+' брат',word.replace(/ый$/,'ая')+' сестра',word+' родственник');}
 if(x===y+1&&y>=2){const word=degree(y);return gender(p,word+' дядя',word.replace(/ый$/,'ая')+' тётя',word+' родственник (старшее поколение)');}
 if(y===x+1&&x>=2){const word=degree(x);return gender(p,word+' племянник',word.replace(/ый$/,'ая')+' племянница',word+' родственник (младшее поколение)');}
 return 'Боковое родство: '+degree(Math.min(x,y))+' родство, разница поколений — '+Math.abs(x-y);
}
export function relationship(a:Archive,from:string,to:string):Relation{
 const result=(label:string,kind:Relation['kind'],common:string[],steps:Step[],detail:string):Relation=>{
  const trace=emptyTrace();for(const s of steps)stepTrace(trace,s);
  if(from)trace.people.add(from);if(to)trace.people.add(to);
  const uncertainParentage=steps.some(s=>s.kind!=='spouse'&&a.families.find(f=>f.id===s.family)?.parentageUnknown);
  if(uncertainParentage)return {label:'Семейная связь (кровное родство не установлено)',kind:'family',common:[],steps,trace,detail:'В цепочке есть дети, для которых не установлено, являются ли они родными или приёмными. Степень кровного родства не рассчитывается.',uncertain:true};
  return {label,kind,common,steps,trace,detail,uncertain:steps.some(s=>a.families.find(f=>f.id===s.family)?.uncertain)};
 };
 if(!a.people.some(p=>p.id===from)||!a.people.some(p=>p.id===to))return result('Выберите двух родственников','unknown',[],[],'');
 if(from===to)return result('Выбранный профиль','self',[],[],'Это один и тот же человек.');
 const spouses=a.families.find(f=>f.partners.includes(from)&&f.partners.includes(to));
 if(spouses){const p=a.people.find(p=>p.id===to);return result(spouses.former?gender(p,'Бывший супруг','Бывшая супруга','Бывший супруг / супруга'):gender(p,'Супруг','Супруга','Супруг / супруга'),'marriage',[],[{from,to,family:spouses.id,kind:'spouse'}],'Связь через брак.');}
 const left=routes(a,from,'up'),right=routes(a,to,'up');
 const matches=[...left.keys()].filter(id=>right.has(id)).map(id=>({id,x:left.get(id)!.length,y:right.get(id)!.length})).sort((a,b)=>(a.x+a.y)-(b.x+b.y)||Math.max(a.x,a.y)-Math.max(b.x,b.y));
 if(matches.length){
  const best=matches[0],common=matches.filter(m=>m.x===best.x&&m.y===best.y).map(m=>m.id);
  const steps=common.flatMap(id=>[...left.get(id)!,...[...right.get(id)!].reverse().map(flip)]);
  const uniq=[...new Map(steps.map(s=>[s.from+'|'+s.to+'|'+s.family,s])).values()];
  return result(bloodLabel(a,from,to,best.x,best.y,common),'blood',common,uniq,best.x===0||best.y===0?'Прямая линия родства.':'Общие предки: '+common.length+'; поколений до них: '+best.x+' и '+best.y+'.');
 }
 const path=routes(a,from,'all').get(to);
 if(path)return result('Связь через брак / семью','marriage',[],path,'Общих предков в архиве не найдено. Показана цепочка известных семейных связей.');
 return result('Связь пока не установлена','unknown',[],[],'В архиве недостаточно сведений, чтобы построить цепочку.');
}
