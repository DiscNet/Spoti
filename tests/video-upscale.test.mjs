import {test} from 'node:test';
import assert from 'node:assert/strict';
import {inspectResponse,statusURL} from '../api/video-upscale.js';
test('recognizes direct output',()=>assert.deepEqual(inspectResponse({status:true,result:{video_url:'https://api.okarunsystem.com.br/files/demo.mp4'}},'secret'),{state:'ready',url:'https://api.okarunsystem.com.br/files/demo.mp4'}));
test('pending is not ready',()=>{const x=inspectResponse({status:'processing',task_id:'abc',status_url:'/api/ia/tohdvideo/status?id=abc&apikey=secret'},'secret');assert.equal(x.state,'pending');assert.equal(x.job,'abc');assert.equal(x.poll,'https://api.okarunsystem.com.br/api/ia/tohdvideo/status?id=abc')});
test('does not guess status route from job ID',()=>assert.equal(inspectResponse({status:true,job_id:'abc'},'secret').poll,null));
test('rejects echoed input and secret',()=>{const source='https://example.com/demo.mp4';assert.equal(inspectResponse({url:source},'secret',source).state,'unknown');assert.equal(inspectResponse({video_url:'https://example.com/secret.mp4'},'secret').state,'unknown')});
test('rejects foreign status routes',()=>{assert.equal(statusURL('https://example.com/api/ia/tohdvideo/status'),null);assert.equal(statusURL('/api/ia/imagine'),null)});
