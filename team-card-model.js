export const TEAM_TAGS=Object.freeze(["Design","Front-end","Back-end","UI/UX","Motion","Testes","Documentação","Infraestrutura","Pesquisa","Suporte"]);
export const TEAM_CATALOG=Object.freeze({"frame":[["plain","Sem moldura"],["line","Contorno"],["glass","Vidro"],["intaglio","Intaglio"],["botanical","Herbário"],["film","35 mm"],["blueprint","Blueprint"],["astral","Atlas celeste"],["lacquer","Laca"],["prism","Prisma"],["obsidian","Obsidiana"],["grimoire","Grimório"],["thorn","Silva negra"],["eclipseFrame","Eclipse total"],["rift","Fenda"],["burned","Papel carbonizado"],["sigil","Selo arcano"],["machineTerminal","Terminal industrial"],["refugeWindow","Janela do Refúgio"]],"ornament":[["none","Sem decoração"],["laurel","Louro"],["eclipse","Eclipse"],["clover","Órbita de trevos"],["wings","Íris"],["crystal","Cristal"],["rune","Selo"],["petal","Sakura"],["circuit","Circuito"],["shadowHalo","Halo de sombra"],["blackCrest","Brasão negro"],["thornRing","Silva espinhosa"],["inkBurst","Tinta viva"],["grimoireSeal","Selo do grimório"],["machineVisor","Visor mecânico"],["sunLantern","Lanterna solar"]],"effect":[["none","Sem efeito"],["comet","Cometa"],["shutter","Obturador"],["petals","Pétalas"],["spectrum","Espectro"],["ink","Tinta"],["stardust","Poeira estelar"],["scan","Varredura"],["redMist","Névoa rubra"],["emberVein","Veios em brasa"],["shadowSweep","Sombra rasante"],["inkPulse","Pulso de tinta"],["voidArc","Arco do vazio"],["terminalBoot","Inicialização CRT"],["worldPixels","Pixels do mundo"]],"plate":[["none","Sem placa"],["engraved","Gravura"],["ticket","Bilhete"],["velvet","Veludo"],["chrome","Cromado"],["terminal","Terminal"],["seal","Selo editorial"],["machineLabel","Placa de identificação"],["dialogBox","Caixa de diálogo"]],"prefix":[["none","Sem prefixo"],["clover5","Trevo de cinco folhas"]],"finish":[["profile","Cor do perfil"],["brass","Latão"],["jade","Jade"],["silver","Prata"],["ruby","Rubi"],["ivory","Marfim"],["obsidian","Obsidiana negra"],["machineSteel","Aço industrial"],["refugeAmber","Âmbar do Refúgio"]],"nameFont":[["default","Original"],["serif","Editorial"],["mono","Monoespaçada"],["condensed","Condensada"]],"intensity":[["soft","Discreta"],["normal","Equilibrada"],["bold","Expressiva"]]});
export const TEAM_STYLE=Object.freeze({accent:['violet','cyan','amber','rose','mono'],preset:['aurora','orbit','ribbon','grid','minimal','ultrakill','oneshot'],shape:['round','soft','square'],motion:['full','subtle','off'],layout:['left','center','compact'],frame:TEAM_CATALOG.frame.map(x=>x[0]),ornament:TEAM_CATALOG.ornament.map(x=>x[0]),effect:TEAM_CATALOG.effect.map(x=>x[0]),plate:TEAM_CATALOG.plate.map(x=>x[0]),prefix:TEAM_CATALOG.prefix.map(x=>x[0]),finish:TEAM_CATALOG.finish.map(x=>x[0]),nameFont:TEAM_CATALOG.nameFont.map(x=>x[0]),intensity:TEAM_CATALOG.intensity.map(x=>x[0])});
const pick=(v,a,d)=>a.includes(v)?v:d,clean=(v,n)=>typeof v==='string'?v.trim().slice(0,n):'';
export function validCoverName(n){return typeof n==='string'&&/^vimo-cover-[a-f0-9-]{36}\.(webp|jpg)$/.test(n)}
export function normalizeTags(v){return [...new Set((typeof v==='string'?v.split(','):Array.isArray(v)?v:[]).filter(x=>TEAM_TAGS.includes(x)))].slice(0,5)}
export const TEAM_DECOR_DEFAULTS=Object.freeze({"ornament":"none","effect":"none","plate":"none","prefix":"none","finish":"profile","nameFont":"default","intensity":"normal"});
export function normalizeDecor(value={}){return Object.fromEntries(Object.entries(TEAM_DECOR_DEFAULTS).map(([k,d])=>[k,pick(value[k],TEAM_STYLE[k],d)]))}
export function teamAppearance(m={}){
 return {...normalizeDecor({ornament:m.vimo_team_ornament,effect:m.vimo_team_effect,plate:m.vimo_team_plate,prefix:m.vimo_team_prefix,finish:m.vimo_team_finish,nameFont:m.vimo_team_name_font,intensity:m.vimo_team_intensity}),accent:pick(m.vimo_accent,TEAM_STYLE.accent,'violet'),preset:pick(m.vimo_preset,TEAM_STYLE.preset,'aurora'),shape:pick(m.vimo_shape,TEAM_STYLE.shape,'round'),motion:pick(m.vimo_motion,TEAM_STYLE.motion,'full'),layout:pick(m.vimo_team_layout,TEAM_STYLE.layout,'left'),frame:pick(m.vimo_team_frame,TEAM_STYLE.frame,'line'),tags:normalizeTags(m.vimo_team_tags),description:clean(m.vimo_team_description,160),status:clean(m.vimo_team_status,60),showAdmin:m.vimo_team_admin==='yes',showCover:m.vimo_team_cover==='yes'};
}

export const GRIMOIRE_COLLECTION=Object.freeze({frame:'grimoire',ornament:'shadowHalo',effect:'redMist',plate:'engraved',prefix:'clover5',finish:'obsidian',nameFont:'serif',intensity:'bold'});

// New profiles default to syncing their selected display assets on save.
// Preserve every legacy privacy choice; previously stored private assets are not published retroactively.
export function teamVisibility(m={}){
 const old=['vimo_team_public','vimo_team_avatar','vimo_team_cover'].some(k=>m[k]==='yes'||m[k]==='no');
 if(!old)return m.vimo_display_name||m.vimo_avatar||m.vimo_cover?'role':'full';
 if(m.vimo_team_public!=='yes')return 'role';
 const avatar=m.vimo_team_avatar==='yes',cover=m.vimo_team_cover==='yes';
 return avatar&&cover?'full':avatar?'avatar':cover?'cover':'name';
}
export function teamVisibilityFlags(v){
 const publicProfile=['full','avatar','cover','name'].includes(v);
 return {teamPublic:publicProfile,teamAvatar:publicProfile&&(v==='full'||v==='avatar'),showCover:publicProfile&&(v==='full'||v==='cover')};
}

export const GAME_COLLECTIONS=Object.freeze({
 ultrakill:Object.freeze({preset:'ultrakill',accent:'cyan',shape:'square',frame:'machineTerminal',ornament:'machineVisor',effect:'terminalBoot',plate:'machineLabel',prefix:'none',finish:'machineSteel',nameFont:'condensed',intensity:'bold'}),
 oneshot:Object.freeze({preset:'oneshot',accent:'amber',shape:'square',frame:'refugeWindow',ornament:'sunLantern',effect:'worldPixels',plate:'dialogBox',prefix:'none',finish:'refugeAmber',nameFont:'mono',intensity:'normal'})
});
