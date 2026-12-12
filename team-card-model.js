export const TEAM_TAGS=Object.freeze(["Design","Front-end","Back-end","UI/UX","Motion","Testes","Documentação","Infraestrutura","Pesquisa","Suporte"]);
export const TEAM_STYLE=Object.freeze({accent:['violet','cyan','amber','rose','mono'],preset:['aurora','orbit','ribbon','grid','minimal'],shape:['round','soft','square'],motion:['full','subtle','off'],layout:['left','center','compact'],frame:['plain','line','glass']});
const pick=(v,a,d)=>a.includes(v)?v:d,clean=(v,n)=>typeof v==='string'?v.trim().slice(0,n):'';
export function validCoverName(n){return typeof n==='string'&&/^vimo-cover-[a-f0-9-]{36}\.(webp|jpg)$/.test(n)}
export function normalizeTags(v){return [...new Set((typeof v==='string'?v.split(','):Array.isArray(v)?v:[]).filter(x=>TEAM_TAGS.includes(x)))].slice(0,5)}
export function teamAppearance(m={}){
 return {accent:pick(m.vimo_accent,TEAM_STYLE.accent,'violet'),preset:pick(m.vimo_preset,TEAM_STYLE.preset,'aurora'),shape:pick(m.vimo_shape,TEAM_STYLE.shape,'round'),motion:pick(m.vimo_motion,TEAM_STYLE.motion,'full'),layout:pick(m.vimo_team_layout,TEAM_STYLE.layout,'left'),frame:pick(m.vimo_team_frame,TEAM_STYLE.frame,'line'),tags:normalizeTags(m.vimo_team_tags),description:clean(m.vimo_team_description,160),status:clean(m.vimo_team_status,60),showAdmin:m.vimo_team_admin==='yes',showCover:m.vimo_team_cover==='yes'};
}
