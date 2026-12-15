(() => {
  'use strict';
  const clock=document.getElementById('brasilia-clock'),value=document.getElementById('weather-value'),label=document.getElementById('weather-label'),icon=document.getElementById('weather-icon');
  if(!clock||!value||!label||!icon)return;
  const formatter=new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  const date=document.getElementById('brasilia-date');
  const city=document.getElementById('weather-city'),updated=document.getElementById('utility-weather-updated'),permission=document.getElementById('utility-weather-permission');
  const weather=icon.closest('.context-weather'),utility=document.querySelector('.studio-utilities'),network=document.getElementById('utility-network-state');
  const localTime=new Intl.DateTimeFormat('pt-BR',{hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  function syncNetwork(){if(!network)return;const connected=navigator.onLine;network.textContent=connected?'Online':'Sem conexão';network.closest('.utility-network').dataset.connection=connected?'online':'offline';}
  syncNetwork();window.addEventListener('online',syncNetwork);window.addEventListener('offline',syncNetwork);
  if(utility){
    document.addEventListener('pointerdown',e=>{if(utility.open&&!utility.contains(e.target)&&!e.target.closest?.('.privacy-banner'))utility.open=false;});
    document.addEventListener('keydown',e=>{if(e.key==='Escape'&&utility.open&&!e.defaultPrevented&&document.querySelector('.privacy-banner')?.hidden!==false){utility.open=false;utility.querySelector('summary')?.focus();}});
  }
  const dateFormat=new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',weekday:'short',day:'numeric',month:'short'});
  function tick(){const now=new Date();clock.textContent=formatter.format(now);clock.dateTime=now.toISOString();if(date)date.textContent=dateFormat.format(now);}
  const paths={
    sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
    moon:'<path d="M20.5 15A9 9 0 0 1 9 3.5 9 9 0 1 0 20.5 15Z"/>',
    cloud:'<path d="M6 17h12a4 4 0 0 0 0-8h-1a5.5 5.5 0 0 0-10.6 1.3A3.4 3.4 0 0 0 6 17Z"/>',
    partly:'<path d="M10 4V2M4 6 2.5 4.5M2 11h2m9-6 1.5-1.5M5 14a5 5 0 1 1 7-7M7 19h11a3.5 3.5 0 1 0-.4-7 5 5 0 0 0-9.7 1.2A3 3 0 1 0 7 19Z"/>',
    fog:'<path d="M4 9h16M2 13h20M5 17h14"/>',
    rain:'<path d="M6 15h12a4 4 0 0 0 0-8h-1A5.5 5.5 0 0 0 6.4 8.3 3.4 3.4 0 0 0 6 15Zm2 3-1 3m5-3-1 3m5-3-1 3"/>',
    snow:'<path d="M12 3v18M4 7l16 10M4 17 20 7M9 5l3 3 3-3M9 19l3-3 3 3"/>',
    storm:'<path d="M5 15a4 4 0 0 1 1-8 5.5 5.5 0 0 1 10.5 1H18a3.5 3.5 0 0 1 0 7M13 11l-4 6h5l-3 5"/>'
  };
  function condition(code,day){
 if(code===0)return [day?'Céu limpo':'Noite limpa',day?'sun':'moon'];
 if(code===1||code===2)return ['Parcialmente nublado',day?'partly':'cloud'];
 if(code===3)return ['Nublado','cloud'];
 if(code===45||code===48)return ['Neblina','fog'];
 if([51,53,55,56,57].includes(code))return ['Garoa','rain'];
 if([61,63,65,66,67,80,81,82].includes(code))return ['Chuva','rain'];
 if([71,73,75,77,85,86].includes(code))return ['Neve','snow'];
 if([95,96,99].includes(code))return ['Trovoadas','storm'];
 return ['Condição indisponível','cloud'];
}
  let busy=false,lastAttempt=0,lastSuccess=0,weatherController=null;
  const allowed=()=>window.SpotiPrivacy?.allows("weather")===true;
  function resetWeather(){weatherController?.abort();lastSuccess=0;lastAttempt=0;value.textContent="--°";label.textContent="Localização desativada";label.removeAttribute("title");icon.innerHTML=paths.cloud;if(city)city.textContent="Clima local";if(updated){updated.hidden=true;updated.textContent='';}if(permission)permission.hidden=false;if(weather)weather.dataset.condition='unavailable';}
  async function updateWeather(){
    if(!allowed()||busy||document.hidden)return;
    busy=true;lastAttempt=Date.now();if(permission)permission.hidden=true;if(!lastSuccess){label.textContent='Buscando clima…';if(city)city.textContent='Clima local';}
    const controller=weatherController=new AbortController(),timeout=setTimeout(()=>controller.abort(),10000);
    try{
      const response=await fetch('/api/weather',{cache:'no-store',signal:controller.signal});
      if(!response.ok)throw Error('weather unavailable');
      const data=await response.json();if(!allowed())return;
      if(typeof data.city!=='string'||!data.city||!Number.isFinite(data.temperature)||!Number.isInteger(data.code))throw Error('invalid data');
      const [description,type]=condition(data.code,data.isDay);
      value.textContent=Math.round(data.temperature)+'°C';
      label.textContent=city?description:data.city+', '+description;
      if(city){city.textContent=data.city;city.title=data.city;}
      label.title=label.textContent;
      icon.innerHTML=paths[type];if(weather)weather.dataset.condition=type;
      lastSuccess=Date.now();if(updated){updated.textContent='Atualizado às '+localTime.format(new Date(lastSuccess));updated.hidden=false;}
    }catch{
      if(!allowed())return;
      if(!lastSuccess||Date.now()-lastSuccess>30*60*1000){
        value.textContent='--°';label.textContent='Clima indisponível';label.removeAttribute('title');icon.innerHTML=paths.cloud;if(city){city.textContent='Clima local';city.removeAttribute('title');}if(updated)updated.hidden=true;if(weather)weather.dataset.condition='unavailable';
      }else label.textContent=(label.title||'Clima local')+' (desatualizado)';
    }finally{clearTimeout(timeout);busy=false;weatherController=null;}
  }
  tick();
  setInterval(()=>{if(!document.hidden)tick()},1000);
  if(allowed())updateWeather();else resetWeather();
  document.addEventListener("spoti:privacy",()=>{if(allowed())updateWeather();else resetWeather()});
  setInterval(()=>{if(!document.hidden)updateWeather()},15*60*1000);
  document.addEventListener('visibilitychange',()=>{
    if(!document.hidden){tick();if(Date.now()-lastAttempt>=15*60*1000)updateWeather();}
  });
})();
