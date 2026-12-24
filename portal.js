const site=location.hostname.replace(/^www\./,'')
const services={
 'net-orion.it':['Orion','Verifica la copertura FWA','/#copertura','Copertura'],
 'infohorizon.it':['InfoHorizon','Consulta i documenti del gruppo','/','Documenti'],
 'sbrotto-holding.it':['S. Brotto Holding','Conosci le società del gruppo','/#ecosistema-1','Partnership'],
 'sb-horizon.it':['Horizon Italia','Scopri i servizi in Italia','/','Assistenza'],
 'sb-horizon.eu':['Horizon Global','Esplora la rete internazionale','/','Assistenza']
}
const host=document.createElement('div')
host.setAttribute('translate','no')
document.body.append(host)
const root=host.attachShadow({mode:'open'})
root.innerHTML=`<style>
:host{font:15px/1.45 system-ui;color:#122744;text-align:left;letter-spacing:normal}
*{box-sizing:border-box}button,a,input,select,textarea{font:inherit}
button,a{cursor:pointer;border:none;border-radius:12px;padding:10px 14px;background:#114f61;color:white;text-decoration:none}
button:disabled{opacity:.55}button:hover,a:hover{filter:brightness(1.15)}
.bar{position:fixed;z-index:110;bottom:calc(10px + env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);display:flex;align-items:center;background:#082237;color:white;padding:5px;border:1px solid #fff3;border-radius:18px;box-shadow:0 6px 25px #001c3740;width:max-content;max-width:96vw}
.bar a{background:transparent;padding:4px 10px;font-size:13px;line-height:1.25}
.bar b{color:#8cf0d9;display:block}.bar button{padding:9px;background:transparent;font-size:18px}
dialog{background:white;color:#112943;border:none;border-radius:22px;width:min(460px,94vw);padding:24px;max-height:86dvh;box-shadow:0 22px 90px #00132955}
dialog::backdrop{background:#031728aa}h2,h3,p{margin:8px 0 14px}small{color:#196358;font-weight:700}
.close{float:right}input,select,textarea{width:100%;margin:5px 0 14px;padding:12px;border:1px solid #aebcc7;border-radius:10px;color:#10243a;background:white}
article{border-top:1px solid #dee5eb;padding:12px 0;overflow-wrap:anywhere}
article button,form button{margin:4px;font-size:14px}.secondary{background:#e8f1f3;color:#114f61}
output{display:block;color:#9e3b15;white-space:pre-line}#news{white-space:pre-wrap;overflow-wrap:anywhere}
@media print{.bar,dialog{display:none}}
</style>
<div class="bar"><a></a><button aria-label="Servizio successivo">›</button><button aria-label="Chiudi promozione">×</button></div>
`
const $=q=>root.querySelector(q)
const node=(tag,text,parent)=>{const el=document.createElement(tag);el.textContent=text;parent.append(el);return el}
const bar=$('.bar'),link=$('a'),dialog=$('dialog'),section=$('section')
const offers=Object.entries(services).filter(([domain])=>domain!==site).map(([domain,[title,text,path]])=>[title,text,'https://'+domain+path])
for(const [domain,title,description] of [
 ['ioregreen.it','iORE Green','Energia e servizi per la casa'],
 ['hcinstitute.it','Horizon Core Institute','Esplora l’istituto'],
 ['horizon-globaltour.it','GlobalTour','Scopri le destinazioni'],
 ['orionos.it','OrionOS','Conosci il sistema operativo'],
 ['hubsoft-horizon.it','Horizon Store','Esplora le applicazioni'],
 ['orionsearch.it','Orion Search','Cerca sul web'],
 ['horizongames.it','Horizon Games','Scopri i giochi'],
 ['pl-globalaura.com','Aura','Servizi per artisti ed etichette'],
 ['orion-ai.it','Orion AI','Esplora l’assistente'],
 ['landrafashion.it','LandraFashion','Scopri la moda']
])if(site!==domain)offers.push([title,description,'https://'+domain+'/'])
const now=new Date()
if(now.getMonth()===11||(now.getMonth()===0&&now.getDate()<=6)){
 offers.unshift(['Buone feste · Santa Tracker','Segui il viaggio di Maria e Giuseppe →','https://sb-horizon.eu/santatracker/'])
 offers.splice(1,0,['Speciale feste','Scopri i servizi Horizon →','https://sb-horizon.it/'])
}
let index=0
let rotate
function schedule(){
 clearTimeout(rotate)
 if(!bar.isConnected||document.hidden||bar.matches(':focus-within,:hover'))return
 rotate=setTimeout(()=>{next();schedule()},12000)
}
if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
 for(const type of ['mouseenter','mouseleave','focusin','focusout'])bar.addEventListener(type,()=>queueMicrotask(schedule))
 document.addEventListener('visibilitychange',schedule)
 schedule()
}
function next(){
 const [title,text,url]=offers[index++%offers.length]
 link.replaceChildren()
 node('b',title,link)
 link.append(text)
 link.href=url
 
}
next()
$('.bar button').onclick=next
$('.bar button:last-child').onclick=()=>{clearTimeout(rotate);bar.remove();try{sessionStorage.setItem('hide-network','1')}catch{}}
try{if(sessionStorage.getItem('hide-network'))bar.remove()}catch{}
