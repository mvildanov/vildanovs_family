import type {Archive} from './types';
const clean=(s:string)=>s.replace(/\r?\n/g,' ').replace(/@/g,'@@');
const months=['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'];
const date=(s:string)=>{const m=s.match(/^(\d{2})\.(\d{2})\.(\d{4})$/);return m?m[1]+' '+months[Number(m[2])-1]+' '+m[3]:/^(0[1-9]|1[0-2])\.\d{4}$/.test(s)?months[Number(s.slice(0,2))-1]+' '+s.slice(3):/^\d{4}$/.test(s)?s:/^\d{4}[–-]\d{4}$/.test(s)?'BET '+s.slice(0,4)+' AND '+s.slice(-4):/^(0[1-9]|1[0-2])[–-](0[1-9]|1[0-2])\.\d{4}$/.test(s)?'BET '+months[Number(s.slice(0,2))-1]+' '+s.slice(-4)+' AND '+months[Number(s.slice(3,5))-1]+' '+s.slice(-4):'('+clean(s)+')'};
export function gedcom(a:Archive){
 const l=['0 HEAD','1 SOUR VILDANOV_ARCHIVE','1 GEDC','2 VERS 5.5.1','2 FORM LINEAGE-LINKED','1 CHAR UTF-8'];
 const ids=new Map(a.people.map((p,i)=>[p.id,'@I'+(i+1)+'@']));const fids=new Map(a.families.map((f,i)=>[f.id,'@F'+(i+1)+'@']));
 function note(s:string){if(s)l.push('1 NOTE '+clean(s))}
 for(const p of a.people){
  const parts=p.name.trim().split(/\s+/);const name=parts.length>=3?parts.slice(0,-1).join(' ')+' /'+parts.at(-1)+'/':p.name;
  l.push('0 '+ids.get(p.id)+' INDI','1 NAME '+clean(name),'1 SEX '+p.sex);
  if(p.birth||p.place){l.push('1 BIRT');if(p.birth)l.push('2 DATE '+date(p.birth));if(p.place)l.push('2 PLAC '+clean(p.place))}
  if(p.death)l.push('1 DEAT','2 DATE '+date(p.death));else if(p.deceased)l.push('1 DEAT Y');
  if(p.maiden)note('Девичья фамилия: '+p.maiden);
  note(p.bio);note('Статус: '+p.status);if(p.photo)note('Фотография в оригинальном архиве (JSON), не включена в GEDCOM');
  for(const s of p.sources)note('Источник: '+s);
  for(const f of a.families){if(f.partners.includes(p.id))l.push('1 FAMS '+fids.get(f.id));if(f.children.includes(p.id)){l.push('1 FAMC '+fids.get(f.id));if(f.uncertain)l.push('2 STAT challenged','2 NOTE Родство предварительное');if(f.parentageUnknown)l.push('2 NOTE Тип родства не установлен: родной или приёмный ребёнок')}}
 }
 for(const f of a.families){l.push('0 '+fids.get(f.id)+' FAM');const ps=f.partners.map(id=>a.people.find(p=>p.id===id)!);const h=ps.find(p=>p.sex==='M')||ps[0];const w=ps.find(p=>p.id!==h.id);l.push('1 '+(h.sex==='F'?'WIFE':'HUSB')+' '+ids.get(h.id));if(w)l.push('1 '+(h.sex==='F'?'HUSB':'WIFE')+' '+ids.get(w.id));for(const id of f.children)l.push('1 CHIL '+ids.get(id));if(f.marriageDate||f.marriagePlace){l.push('1 MARR');if(f.marriageDate)l.push('2 DATE '+date(f.marriageDate));if(f.marriagePlace)l.push('2 PLAC '+clean(f.marriagePlace))}if(f.uncertain)note('Связь предварительная');if(f.parentageUnknown)note('Тип родства с детьми не установлен: родные или приёмные');note(f.note)}
 return l.concat('0 TRLR','').join('\r\n');
}
