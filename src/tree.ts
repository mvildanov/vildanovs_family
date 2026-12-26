import type {Node,Edge} from '@xyflow/react';
import type {Archive,Person} from './types';
import {lineage,emptyTrace,type Relation} from './kinship.ts';

export const W=212,H=108,GAP=54;
type Point={x:number;y:number};
type Segment={a:Point;b:Point};
type Route={familyId:string;parent:string;parentHandle:string;source:Point;children:{id:string;point:Point}[];lane:number;uncertain:boolean};
export type RouteData={normal:string;highlight:string;dots:Point[];activeDots:Point[];active:boolean;uncertain:boolean;familyId:string;childIds:string[];activeChildIds:string[];lane:number;sourceX:number;childXs:number[];color:string};
export function ancestors(a:Archive,selected:string){
 const people=new Set<string>(),families=new Map<string,Set<string>>(),visited=new Set<string>();
 function up(id:string){
  if(visited.has(id))return;
  visited.add(id);
  for(const f of a.families.filter(f=>f.children.includes(id))){
   if(!families.has(f.id))families.set(f.id,new Set());
   families.get(f.id)!.add(id);
   for(const parent of f.partners){
    if(parent!==selected)people.add(parent);
    up(parent);
   }
  }
 }
 if(selected)up(selected);
 return {people,families};
}

export type HighlightMode=boolean|'up'|'down'|'both'|'off';
export function layout(a:Archive,visible:Set<string>,selected:string,highlight:HighlightMode=true,comparison?:Relation){
 const nodes:Node[]=[],edges:Edge[]=[],pos=new Map<string,Point>();
 const ancestry=!comparison&&(highlight===true||highlight==='up'||highlight==='both')?lineage(a,selected,'up'):emptyTrace();
 const descendants=!comparison&&(highlight==='down'||highlight==='both')?lineage(a,selected,'down'):emptyTrace();
 const compare=comparison?.trace??emptyTrace();
 const colorFor=(family:string)=>compare.families.has(family)||compare.partners.has(family)?'#7445a3':ancestry.families.has(family)?'#145a94':descendants.families.has(family)?'#27834e':'';
 const activeChildren=(family:string)=>compare.families.get(family)??ancestry.families.get(family)??descendants.families.get(family);
 const activePartners=(family:string)=>compare.partners.get(family)??ancestry.partners.get(family)??descendants.partners.get(family);
 const rows=new Map<number,Person[]>();
 const rowGroups=new Map<number,Person[][]>();
 const people=new Map(a.people.map(p=>[p.id,p]));
 for(const p of a.people.filter(p=>visible.has(p.id))){const row=rows.get(p.gen)||[];row.push(p);rows.set(p.gen,row);}
 // Every family gets its own horizontal track in the space above its children.
 const rowYs=new Map<number,number>();
 const lanesByGeneration=new Map<number,Map<string,number>>();
 const gens=[...rows.keys()].sort((x,y)=>x-y);
 let y=0;
 for(const [index,g] of gens.entries()){
  if(index){
   const families=a.families.filter(f=>f.partners.some(id=>visible.has(id)&&(people.get(id)?.gen??g)<g)&&f.children.some(id=>visible.has(id)&&people.get(id)?.gen===g));
   const start=y+H+29;
   lanesByGeneration.set(g,new Map(families.map((f,i)=>[f.id,start+i*22])));
   y+=H+Math.max(106,58+Math.max(0,families.length-1)*22);
  }
  rowYs.set(g,y);
 }
 for(const [g,row] of [...rows.entries()].sort((x,y)=>x[0]-y[0])){
  const byId=new Map(row.map(p=>[p.id,p])),done=new Set<string>(),groups:Person[][]=[];
  const sorted=[...row].sort((x,y)=>rank([x])-rank([y]));
  // Place all spouses of the same person in one group, with the shared partner
  // between the two spouses. This keeps both unions clear and avoids lines through cards.
  const pairs=a.families.filter(f=>f.partners.length===2&&f.partners.every(id=>byId.has(id)));
  const neighbours=(id:string)=>pairs.filter(f=>f.partners.includes(id)).map(f=>f.partners.find(x=>x!==id)!);
  for(const p of sorted){
   if(done.has(p.id))continue;
   const component=new Set<string>();
   function visit(id:string){if(component.has(id))return;component.add(id);neighbours(id).forEach(visit);}
   visit(p.id);
   let order=[...component];
   if(order.length===2){const f=pairs.find(f=>f.partners.every(id=>component.has(id)));if(f)order=[...f.partners];}
   else if(order.length>2){
    const leaves=order.filter(id=>neighbours(id).length===1);
    const first=leaves.find(id=>pairs.some(f=>f.former&&f.partners.includes(id)))??leaves[0];
    if(first&&order.every(id=>neighbours(id).length<=2)){
     const path=[first];while(path.length<order.length){const next=neighbours(path.at(-1)!).find(id=>!path.includes(id));if(!next)break;path.push(next);}if(path.length===order.length)order=path;
    }
   }
   const group=order.map(id=>byId.get(id)!);group.forEach(x=>done.add(x.id));groups.push(group);
  }
  function scores(gr:Person[]){const ps=gr.flatMap(p=>a.families.filter(f=>f.children.includes(p.id)).flatMap(f=>f.partners.map(id=>pos.get(id)?.x).filter((x):x is number=>x!==undefined)));return ps.length?ps.reduce((x,y)=>x+y,0)/ps.length:undefined;}
  groups.sort((u,v)=>{const diff=rank(u)-rank(v);if(diff)return diff;const x=scores(u),y=scores(v);return x!==undefined&&y!==undefined?x-y:0;});
  rowGroups.set(g,groups);
  const total=groups.reduce((s,r)=>s+r.length*W+(r.length-1)*GAP,0)+(groups.length-1)*46;
  let x=-total/2+(g%2?9:0);
  for(const group of groups){for(const p of group){const y=rowYs.get(g)!;pos.set(p.id,{x,y});nodes.push({id:p.id,type:'person',position:{x,y},data:{person:p,ancestor:ancestry.people.has(p.id),descendant:descendants.people.has(p.id),related:compare.people.has(p.id),common:comparison?.common.includes(p.id)},selected:selected===p.id,draggable:false});x+=W+GAP;}x+=46-GAP;}
 }
 // The widest generation is the stable anchor. Align older families over their
 // own children, then align younger groups under their parents. Preserve entire
 // spouse groups and projected separation between cards (weighted isotonic fit).
 const groupWidth=(g:Person[])=>g.length*W+(g.length-1)*GAP;
 const center=(ids:string[])=>{
  const pts=ids.map(id=>pos.get(id)).filter((p):p is Point=>!!p).map(p=>p.x+W/2);
  return pts.length?(Math.min(...pts)+Math.max(...pts))/2:undefined;
 };
 const mean=(xs:number[])=>xs.reduce((a,b)=>a+b,0)/xs.length;
 const groupCenter=(gr:Person[])=>pos.get(gr[0].id)!.x+groupWidth(gr)/2;
 function desired(gr:Person[],up:boolean){
  const x: number[]=[];
  for(const f of a.families){
   const relation=up?f.partners:f.children;
   const other=up?f.children:f.partners;
   const members=gr.filter(p=>relation.includes(p.id));
   if(!members.length)continue;
   const target=center(other);
   if(target===undefined)continue;
   const relative=mean(members.map(p=>pos.get(p.id)!.x+W/2))-groupCenter(gr);
   x.push(target-relative);
  }
  return x.length?{target:mean(x),orderTarget:Math.min(...x),weight:3}:{target:groupCenter(gr),orderTarget:groupCenter(gr),weight:.25};
 }
 function align(g:number,up:boolean){
  const groups=rowGroups.get(g)!;
  const entries=groups.map(gr=>({gr,...desired(gr,up)}));
  // Downward rows follow the actual order of their parents, not a broad
  // branch category (a married couple may join two branches).
  if(!up)entries.sort((a,b)=>a.orderTarget-b.orderTarget);
  let offset=0;
  const blocks:{start:number;end:number;weight:number;value:number}[]=[];
  const starts:number[]=[];
  entries.forEach((e,i)=>{
   starts.push(offset);
   const v=e.target-groupWidth(e.gr)/2-offset;
   blocks.push({start:i,end:i,weight:e.weight,value:v});
   while(blocks.length>1&&blocks.at(-2)!.value>blocks.at(-1)!.value){
    const right=blocks.pop()!,left=blocks.pop()!;
    blocks.push({start:left.start,end:right.end,weight:left.weight+right.weight,value:(left.value*left.weight+right.value*right.weight)/(left.weight+right.weight)});
   }
   offset+=groupWidth(e.gr)+46;
  });
  for(const block of blocks)for(let i=block.start;i<=block.end;i++){
   const gr=entries[i].gr;
   const left=Math.round(block.value+starts[i]);
   gr.forEach((p,j)=>{const point=pos.get(p.id)!;point.x=left+j*(W+GAP);});
  }
  rowGroups.set(g,entries.map(e=>e.gr));
 }
 if(gens.length){
  const anchor=gens.reduce((best,g)=>rows.get(g)!.length>rows.get(best)!.length?g:best,gens[0]);
  const ai=gens.indexOf(anchor);
  // Reserve space below each anchor group for its child groups.
  const anchorGroups=rowGroups.get(anchor)!;
  const nextGroups=rowGroups.get(gens[ai+1])??[];
  const allocated=anchorGroups.map(gr=>{
   const children=new Set(a.families.filter(f=>f.partners.some(id=>gr.some(p=>p.id===id))).flatMap(f=>f.children));
   const childGroups=nextGroups.filter(cg=>cg.some(p=>children.has(p.id)));
   const width=childGroups.reduce((sum,cg)=>sum+groupWidth(cg)+46,0)-46;
   return Math.max(groupWidth(gr),width);
  });
  let anchorX=-(allocated.reduce((sum,w)=>sum+w+46,0)-46)/2;
  anchorGroups.forEach((gr,i)=>{
   const x=Math.round(anchorX+(allocated[i]-groupWidth(gr))/2);
   gr.forEach((p,j)=>pos.get(p.id)!.x=x+j*(W+GAP));
   anchorX+=allocated[i]+46;
  });

  for(let i=ai-1;i>=0;i--)align(gens[i],true);
  for(let i=ai+1;i<gens.length;i++)align(gens[i],false);
 }
 // Node positions share the point coordinates with pos, but keep the binding
 // explicit if the renderer's node construction is changed in the future.
 for(const n of nodes)n.position=pos.get(n.id)!;
 const routes:Route[]=[];
 for(const f of a.families){
  const ps=f.partners.filter(id=>pos.has(id));if(!ps.length)continue;
  const color=colorFor(f.id),active=!!color,activePs=activePartners(f.id);
  const line=(id:string)=>({stroke:activePs?.has(id)?color:f.uncertain?'#b57c40':'#87948e',strokeWidth:activePs?.has(id)?5:1.7,strokeDasharray:f.uncertain?'6 4':undefined,opacity:activePs?.has(id)?1:.85});
  let parent=ps[0],handle='bottom',source={x:pos.get(parent)!.x+W/2,y:pos.get(parent)!.y+H};
  if(ps.length===2){
   const ordered=[...ps].sort((x,y)=>pos.get(x)!.x-pos.get(y)!.x);
   const l=pos.get(ordered[0])!,r=pos.get(ordered[1])!,id='union-'+f.id;
   const center={x:(l.x+W+r.x)/2,y:l.y+H/2};
   nodes.push({id,type:'union',position:{x:center.x-12,y:center.y-12},data:{active,color,former:f.former,note:f.note},draggable:false,selectable:false});
   edges.push({id:id+'l',source:ordered[0],sourceHandle:'right',target:id,targetHandle:'left',type:'straight',style:line(ordered[0]),selectable:false},{id:id+'r',source:ordered[1],sourceHandle:'left-out',target:id,targetHandle:'right',type:'straight',style:line(ordered[1]),selectable:false});
   parent=id;source={x:center.x,y:center.y+12};
  }
  for(const g of gens){
   const children=f.children.filter(id=>pos.has(id)&&people.get(id)?.gen===g).map(id=>({id,point:{x:pos.get(id)!.x+W/2,y:pos.get(id)!.y}}));
   const lane=lanesByGeneration.get(g)?.get(f.id);
   if(children.length&&lane!==undefined)routes.push({familyId:f.id,parent,parentHandle:handle,source,children,lane,uncertain:f.uncertain||!!f.parentageUnknown});
  }
 }
 // Choose each gap's horizontal track order by pairwise crossing cost.
 // An upper track intersects a lower family's incoming stem or an upper
 // family's child drop on the lower track. Minimize these crossings exactly
 // for ordinary gaps; use local swaps for unusually large future trees.
 const bounds=(r:Route)=>[Math.min(r.source.x,...r.children.map(c=>c.point.x)),Math.max(r.source.x,...r.children.map(c=>c.point.x))];
 function aboveCost(upper:Route,lower:Route){
  const [ul,ur]=bounds(upper),[ll,lr]=bounds(lower);
  const inRange=(x:number,l:number,r:number)=>x>l&&x<r;
  return Number(inRange(lower.source.x,ul,ur))+upper.children.filter(c=>inRange(c.point.x,ll,lr)).length;
 }
 for(const g of gens){
  const row=routes.filter(r=>r.children.some(c=>people.get(c.id)?.gen===g));
  if(row.length<2)continue;
  const lanes=row.map(r=>r.lane).sort((a,b)=>a-b);
  let order=row;
  if(row.length<=10){
   const n=row.length,limit=1<<n,dp=Array(limit).fill(Infinity),prev=Array(limit).fill(-1);dp[0]=0;
   for(let mask=1;mask<limit;mask++)for(let j=0;j<n;j++)if(mask&(1<<j)){
    const rest=mask^(1<<j);
    let cost=dp[rest];for(let i=0;i<n;i++)if(rest&(1<<i))cost+=aboveCost(row[i],row[j]);
    if(cost<dp[mask]){dp[mask]=cost;prev[mask]=j;}
   }
   order=[];for(let mask=limit-1;mask;){const j=prev[mask];order.unshift(row[j]);mask^=1<<j;}
  }else{
   order=[...row];
   for(let pass=0;pass<order.length;pass++)for(let i=0;i+1<order.length;i++)if(aboveCost(order[i],order[i+1])>aboveCost(order[i+1],order[i]))[order[i],order[i+1]]=[order[i+1],order[i]];
  }
  order.forEach((r,i)=>r.lane=lanes[i]);
 }
 // Crossings between unrelated families are gaps, never implicit junctions.
 const verticals=routes.flatMap(r=>[{familyId:r.familyId,x:r.source.x,y1:r.source.y,y2:r.lane},...r.children.map(c=>({familyId:r.familyId,x:c.point.x,y1:r.lane,y2:c.point.y}))]);
 for(const r of routes){
  const activeSet=activeChildren(r.familyId);
  const selectedChildren=r.children.filter(c=>activeSet?.has(c.id));
  function geometry(children:Route['children']){
   if(!children.length)return {path:'',dots:[] as Point[]};
   const xs=[r.source.x,...children.map(c=>c.point.x)],left=Math.min(...xs),right=Math.max(...xs);
   const segments:Segment[]=[{a:r.source,b:{x:r.source.x,y:r.lane}},...children.map(c=>({a:{x:c.point.x,y:r.lane},b:c.point}))];
   const crossings=[...new Set(verticals.filter(v=>v.familyId!==r.familyId&&v.y1<r.lane&&v.y2>r.lane&&v.x>left+10&&v.x<right-10&&!xs.some(x=>Math.abs(x-v.x)<12)).map(v=>v.x))].sort((a,b)=>a-b);
   let from=left;
   for(const x of crossings){if(x-8>from)segments.push({a:{x:from,y:r.lane},b:{x:x-8,y:r.lane}});from=Math.max(from,x+8);}
   if(right>from)segments.push({a:{x:from,y:r.lane},b:{x:right,y:r.lane}});
   const dots=[...new Set(xs)].filter(x=>left<x&&x<right).map(x=>({x,y:r.lane}));
   return {path:segments.map(s=>`M ${s.a.x} ${s.a.y} L ${s.b.x} ${s.b.y}`).join(' '),dots};
  }
  const normal=geometry(r.children),active=geometry(selectedChildren);
  const data:RouteData={normal:normal.path,highlight:active.path,dots:normal.dots,activeDots:active.dots,active:!!selectedChildren.length,uncertain:r.uncertain,familyId:r.familyId,childIds:r.children.map(c=>c.id),activeChildIds:selectedChildren.map(c=>c.id),lane:r.lane,sourceX:r.source.x,childXs:r.children.map(c=>c.point.x),color:colorFor(r.familyId)};
  edges.push({id:'family-'+r.familyId+'-'+r.children[0].id,source:r.parent,sourceHandle:r.parentHandle,target:r.children[0].id,targetHandle:'top',type:'familyRoute',data,selectable:false,zIndex:data.active?1:0});
 }
 return {nodes,edges};
}
const rank=(r:Person[])=>r.some(p=>p.branch==='father')?0:r.some(p=>p.branch==='mother')?1:2;
