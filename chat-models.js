// Fixed allowlist derived from Okarun public /api/docs/routes catalog.
// Labels identify provider routes, not independently verified underlying models.
export const DEFAULT_MODEL='gpt5';
export const MODELS=Object.freeze([
 {id:'gpt5',label:'GPT-5',path:'/api/openai/gpt5',field:'text'},
 {id:'gpt4',label:'GPT-4',path:'/api/ia/gpt4',field:'text'},
 {id:'copilot',label:'Copilot',path:'/api/ia/copilot',field:'text'},
 {id:'copilot2',label:'Copilot 2',path:'/api/ia/copilot2',field:'text',variant:'claude-3-5-sonnet'},
 {id:'perplexity',label:'Perplexity',path:'/api/ia/perplexity',field:'text'},
 {id:'blackbox',label:'Blackbox',path:'/api/blackbox',field:'q'},
 {id:'bard',label:'Bard',path:'/api/ia/bard',field:'query'},
 {id:'bing',label:'Bing',path:'/api/ia/bing',field:'query'}
].map(Object.freeze));
export function getModel(id){return MODELS.find(m=>m.id===id)}
export function safeModel(id){return getModel(id)?.id||DEFAULT_MODEL}
