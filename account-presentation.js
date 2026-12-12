/* Ephemeral account presentation cache; never stores a session or any authentication token. */
(()=>{
 'use strict';
 const KEY='vimo.account.presentation.v2',MARK='vimo.account.changed',TTL=5*60*1000,MAX=2800000;
 const versionOK=v=>typeof v==='string'&&/^[0-9a-f-]{36}\/vimo-avatar-[a-f0-9-]{36}\.(?:jpg|webp|gif)$/i.test(v);
 const imageOK=v=>typeof v==='string'&&v.length<=MAX+32&&/^data:image\/(?:jpeg|webp|gif);base64,[A-Za-z0-9+/]+={0,2}$/.test(v);
 const marker=()=>{try{return localStorage.getItem(MARK)||''}catch{return null}};
 function clear(){try{sessionStorage.removeItem(KEY)}catch{}}
 function read(){
  try{
   const mark=marker(),d=JSON.parse(sessionStorage.getItem(KEY)||'null');
   if(mark===null||!d||d.mark!==mark||!Number.isFinite(d.savedAt)||Date.now()-d.savedAt>TTL||d.savedAt>Date.now()+1000||d.authenticated!==true||d.complete!==true||!(/^[a-z0-9_]{3,24}$/).test(d.username||'')){clear();return null}
   const avatarVersion=versionOK(d.avatarVersion)?d.avatarVersion:null;
   return {authenticated:true,complete:true,username:d.username,name:String(d.name||d.username).slice(0,48),shape:['round','soft','square'].includes(d.shape)?d.shape:'round',avatarVersion,avatarData:avatarVersion&&imageOK(d.avatarData)?d.avatarData:null};
  }catch{clear();return null}
 }
 function save(state){
  if(state?.authenticated!==true||state.complete===false||!(/^[a-z0-9_]{3,24}$/).test(state.username||'')){clear();return null}
  const mark=marker();if(mark===null)return null;
  const old=read(),avatarVersion=versionOK(state.avatarVersion)?state.avatarVersion:null;
  let avatarData=null;
  if(avatarVersion){
   if(imageOK(state.avatarData))avatarData=state.avatarData;
   else if(state.avatar&&['image/jpeg','image/webp','image/gif'].includes(state.avatar.type)&&typeof state.avatar.base64==='string'&&state.avatar.base64.length<=MAX){const candidate='data:'+state.avatar.type+';base64,'+state.avatar.base64;if(imageOK(candidate))avatarData=candidate}
   if(!avatarData&&old?.username===state.username&&old.avatarVersion===avatarVersion)avatarData=old.avatarData;
  }
  const value={authenticated:true,complete:true,username:state.username,name:String(state.name||state.username).slice(0,48),shape:['round','soft','square'].includes(state.shape)?state.shape:'round',avatarVersion,avatarData};
  try{sessionStorage.setItem(KEY,JSON.stringify({...value,mark,savedAt:Date.now()}))}catch{
   try{sessionStorage.setItem(KEY,JSON.stringify({...value,avatarData:null,mark,savedAt:Date.now()}))}catch{clear()}
  }
  return value;
 }
 function saveBlob(version,blob){
  const before=read(),mark=marker();if(!before||before.avatarVersion!==version||before.avatarData||!versionOK(version)||!(blob instanceof Blob)||!['image/jpeg','image/webp','image/gif'].includes(blob.type)||blob.size>2097152)return;
  const reader=new FileReader();reader.onload=()=>{
   const now=read();if(mark===marker()&&now?.username===before.username&&now.avatarVersion===version&&imageOK(reader.result))save({...now,avatarData:reader.result});
  };reader.readAsDataURL(blob)
 }
 window.VimoAccountPresentation=Object.freeze({read,save,clear,saveBlob,imageOK});
})();
