import {encodeMp3} from './mp3-encode.js';
self.onmessage=event=>{try{self.postMessage({blob:encodeMp3(event.data)})}catch(e){self.postMessage({error:e?.message||'Falha na codificação MP3.'})}};
