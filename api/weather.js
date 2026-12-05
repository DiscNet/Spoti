// Approximate IP location from Vercel; no visitor IP is sent to the weather provider.
function locationFromHeaders(headers){
 let city=headers['x-vercel-ip-city'];
 const rawLat=headers['x-vercel-ip-latitude'],rawLon=headers['x-vercel-ip-longitude'];
 if(typeof city!=='string'||!city.trim()||typeof rawLat!=='string'||!rawLat.trim()||typeof rawLon!=='string'||!rawLon.trim())return null;
 try{city=decodeURIComponent(city)}catch{}
 city=city.trim().slice(0,100);
 const lat=Number(rawLat),lon=Number(rawLon);
 if(!city||!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180)return null;
 return {city,lat:lat.toFixed(2),lon:lon.toFixed(2)};
}

async function weatherHandler(req,res,fetchWeather=fetch,makeSignal=()=>AbortSignal.timeout(6000)){
 res.setHeader('Cache-Control','private, no-store');
 if(req.method!=='GET'){res.setHeader('Allow','GET');return res.status(405).json({error:'Método inválido.'});}
 const location=locationFromHeaders(req.headers||{});
 if(!location)return res.status(503).json({error:'Localização aproximada indisponível.'});
 try{
  const url='https://api.open-meteo.com/v1/forecast?latitude='+location.lat+'&longitude='+location.lon+'&current=temperature_2m,weather_code,is_day&temperature_unit=celsius';
  const response=await fetchWeather(url,{signal:makeSignal(),headers:{Accept:'application/json'}});
  if(!response.ok)throw Error('upstream unavailable');
  const {current}=await response.json();
  if(!current||!Number.isFinite(current.temperature_2m)||!Number.isInteger(current.weather_code)||![0,1].includes(current.is_day))throw Error('invalid weather');
  return res.status(200).json({city:location.city,temperature:current.temperature_2m,code:current.weather_code,isDay:current.is_day===1});
 }catch{return res.status(502).json({error:'Clima indisponível no momento.'});}
}
export default function handler(req,res){return weatherHandler(req,res)}
