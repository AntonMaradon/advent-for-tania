import fs from 'node:fs';
import {createCipheriv,createDecipheriv,randomBytes,createHmac} from 'node:crypto';
const master=Buffer.from(process.env.ADVENT_MASTER,'hex');
const guest=createHmac('sha256',master).update('guest').digest();
const b=fs.readFileSync('vault.bin'),dec=createDecipheriv('aes-256-gcm',master,b.subarray(0,12));
dec.setAuthTag(b.subarray(-16));
const gifts=JSON.parse(Buffer.concat([dec.update(b.subarray(12,-16)),dec.final()]));
const order=JSON.parse(fs.readFileSync('order.json','utf8'));
if(!Array.isArray(order)||order.length!==15||new Set(order).size!==15||!order.every(n=>Number.isInteger(n)&&n>=1&&n<=15))throw Error('Invalid order');
const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Warsaw',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const i=Number(today.slice(8))-17;
let payload={today};
if(today.startsWith('2026-12-')&&i>=0&&i<15){
 const {secret,art,focus}=gifts[order[i]-1];
 const teasers=gifts.map(g=>g.teaser);
 const j=order[i]-1;
 [teasers[i],teasers[j]]=[teasers[j],teasers[i]];
 payload={today,day:{n:i+1,secret},art,focus,teasers};
}
fs.cpSync('web','dist',{recursive:true});
const iv=randomBytes(12),enc=createCipheriv('aes-256-gcm',guest,iv);
fs.writeFileSync('dist/today.bin',Buffer.concat([iv,enc.update(JSON.stringify(payload)),enc.final(),enc.getAuthTag()]));
console.log('Warsaw',today);
