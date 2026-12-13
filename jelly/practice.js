// Local practice uses the ordinary avatar and scene simulation, without a second input device.
export function practiceSeat(devices,enabled,online){
 if(!enabled||online||!Array.isArray(devices)||devices.length<2||devices.length>4||devices.filter(Boolean).length!==1)return -1;
 return devices.findIndex(id=>!id);
}
export function practiceRespawnReady(body,dt){
 if(!body.eliminated)return false;
 body.practiceDelay=Math.max(0,(body.practiceDelay??1.2)-dt);
 return body.practiceDelay<=1e-8;
}
export function practiceInput(){return {slots:[false,false,false],jump:false,left:false,right:false,up:false,down:false,move:null,direction:null,pointer:null}}
