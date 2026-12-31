/* Sala privada: mensagens cifradas com o código da sala, por servidores públicos de mensagens (MQTT).
   Usa mais de um servidor ao mesmo tempo: se um cair, a sala continua. */
{
const LOCAL=['localhost','127.0.0.1'].includes(location.hostname);
const SRV=LOCAL?['ws://localhost:9001','ws://localhost:9002']:['wss://broker.emqx.io:8084/mqtt','wss://broker.hivemq.com:8884/mqtt','wss://test.mosquitto.org:8081/mqtt'];
const te=new TextEncoder(),td=new TextDecoder();
const cat=(...a)=>{const r=new Uint8Array(a.reduce((n,x)=>n+x.length,0));let o=0;for(const x of a){r.set(x,o);o+=x.length}return r};
const str=s=>{const b=te.encode(s);return cat([b.length>>8,b.length&255],b)};
const pkt=(h,b)=>{const l=[];let n=b.length;do{let d=n%128;n=n>>7;if(n)d|=128;l.push(d)}while(n);return cat([h],l,b)};
class Link{
  constructor(url,R){this.u=url;this.R=R;this.w=1000;this.open()}
  open(){
    if(this.dead)return;clearTimeout(this.rt);this.ok=0;let ws,buf=new Uint8Array(0);
    try{ws=new WebSocket(this.u,'mqtt')}catch{return this.again()}
    this.ws=ws;ws.binaryType='arraybuffer';
    const to=setTimeout(()=>{if(!this.ok)ws.close()},8000);
    ws.onopen=()=>ws.send(pkt(0x10,cat(str('MQTT'),[4,2,0,30],str('ppb'+Math.random().toString(36).slice(2,14)))));
    ws.onmessage=e=>{this.seen=Date.now();buf=cat(buf,new Uint8Array(e.data));
      for(;;){if(buf.length<2)return;let n=0,m=1,i=1,d;do{if(i>=buf.length)return;d=buf[i++];n+=(d&127)*m;m*=128}while(d&128);if(buf.length<i+n)return;
        const h=buf[0],b=buf.slice(i,i+n);buf=buf.slice(i+n);
        if(h>>4==2){if(b[1]){ws.close();return}clearTimeout(to);this.ok=1;this.w=1000;ws.send(pkt(0x82,cat([0,1],str(this.R.t+'/#'),[0])));this.R.change()}
        else if(h>>4==3){const l=b[0]<<8|b[1],q=h>>1&3;this.R.got(td.decode(b.slice(2,2+l)).split('/').pop(),b.slice(2+l+(q?2:0)))}
        else if(h>>4==9)this.R.ready(this)}};
    ws.onclose=()=>{clearTimeout(to);if(this.ws!==ws)return;this.ok=0;this.R.change();this.again()};ws.onerror=()=>{};
  }
  again(){if(this.dead)return;clearTimeout(this.rt);this.rt=setTimeout(()=>this.open(),this.w);this.w=Math.min(this.w*1.7,12000)}
  send(b){if(this.ok&&this.ws.readyState==1)try{this.ws.send(b);return 1}catch{}return 0}
  kick(){if(this.dead)return;if(!this.ws||this.ws.readyState>1||Date.now()-(this.seen||0)>35000){const o=this.ws;this.ws=null;try{o?.close()}catch{}this.w=1000;this.open()}}
  stop(){this.dead=1;clearTimeout(this.rt);try{this.ws?.close()}catch{}}
}
/* on: {msg(tipo,objeto), change(), ready()} */
window.abrirSala=async(code,on)=>{
  const base=await crypto.subtle.importKey('raw',te.encode(code),'PBKDF2',false,['deriveBits']);
  const bits=new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',salt:te.encode('palavra-proibida-v1'),iterations:60000,hash:'SHA-256'},base,512));
  const key=await crypto.subtle.importKey('raw',bits.slice(0,32),'AES-GCM',false,['encrypt','decrypt']);
  const R={t:'ppb1/'+[...bits.slice(32,48)].map(x=>x.toString(16).padStart(2,'0')).join(''),
    change:()=>on.change?.(),ready:()=>on.ready?.(),
    async got(k,b){if(!b.length)return;try{on.msg(k,JSON.parse(td.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:b.slice(0,12)},key,b.slice(12)))))}catch{}},
    get vivo(){return L.some(l=>l.ok&&Date.now()-l.seen<8000)},
    get online(){return L.some(l=>l.ok)},
    async send(k,o,keep){const iv=crypto.getRandomValues(new Uint8Array(12)),c=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},key,te.encode(JSON.stringify(o)))),p=pkt(0x30|(keep?1:0),cat(str(R.t+'/'+k),iv,c));L.forEach(l=>l.send(p))},
    clear(){L.forEach(l=>l.send(pkt(0x31,str(R.t+'/s'))))},
    kick(){L.forEach(l=>l.kick())},stop(){clearInterval(pg);setTimeout(()=>L.forEach(l=>l.stop()),300)}};
  const L=SRV.map(u=>new Link(u,R)),pg=setInterval(()=>L.forEach(l=>{l.send(new Uint8Array([0xC0,0]));if(l.ok&&Date.now()-l.seen>50000)l.kick()}),15000);
  return R;
};
}
