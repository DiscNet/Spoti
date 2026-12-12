// Server-only allowlist. Never trust mutable usernames or user metadata.
export function parseAdminIds(raw){
 if(typeof raw!=='string'||raw.length>16384)return new Set();
 const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
 const entries=raw.split(/[\s,;]+/).filter(Boolean);
 return entries.some(id=>!uuid.test(id))?new Set():new Set(entries.map(id=>id.toLowerCase()));
}
export function isAdmin(user,raw=process.env.VIMO_ADMIN_IDS){
 return typeof user?.id==='string'&&parseAdminIds(raw).has(user.id.toLowerCase());
}
export function adminOverview(user,env=process.env){
 if(!isAdmin(user,env.VIMO_ADMIN_IDS))return null;
 return {role:'administrator',name:typeof user.user_metadata?.vimo_display_name==='string'?user.user_metadata.vimo_display_name.trim().slice(0,48):'',
 checkedAt:new Date().toISOString(),
 deployment:/^[a-f0-9]{40}$/i.test(env.VERCEL_GIT_COMMIT_SHA||'')?env.VERCEL_GIT_COMMIT_SHA.slice(0,12):null,
 environment:['production','preview','development'].includes(env.VERCEL_ENV)?env.VERCEL_ENV:null,
 configuration:{authentication:true,team:!!env.VIMO_TEAM_MEMBERS?.trim(),media:!!env.OKARUN_API_KEY?.trim(),accountService:!!env.SUPABASE_SERVER_KEY?.startsWith('sb_secret_')}};
}
