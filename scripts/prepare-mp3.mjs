import {mkdir,copyFile} from 'node:fs/promises';
import {resolve} from 'node:path';
const source=resolve('node_modules/@breezystack/lamejs');
await mkdir('vendor',{recursive:true});
await copyFile(resolve(source,'dist/lamejs.js'),'vendor/lamejs.js');
await copyFile(resolve(source,'LICENSE'),'vendor/lamejs-LICENSE.txt');
