const msg=s=>{const p=document.createElement('p');p.style='margin:32vh auto;max-width:440px;padding:24px;text-align:center;font:23px/1.5 Georgia';p.textContent=s;document.body.replaceChildren(p)};
async function get(){
 const r=await fetch('./today.json?v='+crypto.randomUUID(),{cache:'no-store'});
 if(!r.ok)throw Error('network');
 return r.json();
}
try{
 const {today,day,art,focus,teasers}=await get();
 let last=today;
 async function check(){try{if((await get()).today!==last)location.reload()}catch{}}
 setInterval(check,60000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)check()});
 addEventListener('pageshow',e=>{if(e.persisted)check()});
 if(!day)msg(today<'2026-12-17'?'Перший подарунок чекає 17 грудня.':'Усі дні календаря минули. З Новим роком!');
 else{
 const days=teasers.map((teaser,i)=>({n:i+1,date:'2026-12-'+(17+i),teaser,unlocked:i===day.n-1,...(i===day.n-1?day:{})}));
 window.DEMO={data:()=>({title:'Адвент для Тані',today,timezone:'Europe/Warsaw',days}),art:()=>null};
 await import('./app.js');
 const template=await (await fetch('./scene.js')).text();
 const src=template.replace('__ART__',()=>art).replace('__FOCUS__',JSON.stringify(focus));
 const url=URL.createObjectURL(new Blob([src],{type:'text/javascript'}));
 try{await import(url)}finally{URL.revokeObjectURL(url)}
 }
}catch(e){msg('Не вдалося завантажити гірлянду. Онови сторінку.')}
