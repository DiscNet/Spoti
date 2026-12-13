// Offsets and lengths (seconds) in the shared mono effects bank.
const cues={"jump":[0.0,0.0625],"start":[0.1625,0.3875],"splat":[0.65,0.461],"water":[1.211,1.65],"select":[2.961,0.0334],"accept":[3.0944,1.5],"dash":[4.6944,1.0906],"bowPull":[5.885,0.9726],"bowShot":[6.9576,0.8675],"rock":[7.9251,1.65],"blast":[9.6751,1.65],"spike":[11.4251,1.65],"mine":[13.1751,1.4634],"throw":[14.7385,0.3831],"teleport":[15.2217,1.5143],"place":[16.836,1.5079],"propel":[18.4439,1.65],"time":[20.1939,1.65],"hook":[21.9439,0.7353],"gust":[22.7792,1.65],"drill":[24.5292,0.6449],"heal":[25.2741,1.1199],"coil":[26.494,1.0],"roll":[27.594,1.2744],"meter":[28.9684,1.5979],"beam":[30.6663,1.5012],"meteor":[32.2675,1.65],"blink":[34.0175,1.65],"smoke":[35.7675,1.2038],"scale":[37.0713,1.2905],"magnet":[38.4618,0.8114],"invisible":[39.3732,1.65],"hole":[41.1232,1.65],"pop":[42.8732,0.1537],"swap":[43.1269,1.65],"bite":[44.8769,0.5803],"swallow":[45.5571,0.3603],"drillEnd":[46.0175,0.2682],"chargeUp":[46.3857,1.65],"land":[48.1357,0.656],"bump":[48.8917,0.9945],"bounce":[49.9862,1.65],"impact":[51.7362,1.65],"stoneImpact":[53.4862,1.65]};

// Decode once, after a gesture. Keep a small voice budget on mobile.
let buffer,loading;
const voices=new Set(),last=new Map();
export function prepareCues(context){
 if(loading||buffer||!context)return;
 loading=fetch(new URL('./sounds.mp3?v=2',import.meta.url))
   .then(response=>{if(!response.ok)throw Error();return response.arrayBuffer()})
   .then(bytes=>context.decodeAudioData(bytes)).then(decoded=>{buffer=decoded})
   .catch(()=>{loading=null})
}
export function playCue(context,name,volume){
 if(!Object.hasOwn(cues,name)||!volume)return false;
 if(!buffer){prepareCues(context);return false}
 const time=context.currentTime;
 if(voices.size>=10||time-(last.get(name)??-1)<.055)return true;
 const [offset,length]=cues[name],source=context.createBufferSource(),gain=context.createGain();
 source.buffer=buffer;
 gain.gain.value=Math.min(1,volume/100)*.4;
 gain.gain.setValueAtTime(gain.gain.value,time+length-.015);
 gain.gain.linearRampToValueAtTime(0,time+length);
 source.connect(gain);gain.connect(context.destination);
 source.onended=()=>{voices.delete(source);source.disconnect();gain.disconnect()};
 source.start(time,offset,length);
 last.set(name,time);voices.add(source);return true
}
