import test from 'node:test';
import assert from 'node:assert/strict';
import {guardRequest} from '../lib/request-guard.js';
function make(headers={},ip='192.0.2.1'){
 const req={method:'POST',headers:{host:'spoti.com.br',origin:'https://spoti.com.br','content-type':'application/json',...headers},socket:{remoteAddress:ip}};
 const res={code:0,headers:{},setHeader(k,v){this.headers[k]=v},status(c){this.code=c;return this},json(v){this.body=v;return this}};
 return [req,res];
}
test('reject cross-site and mismatched origin',()=>{for(const h of [{'sec-fetch-site':'cross-site'},{origin:'https://example.com'}]){const [q,s]=make(h);assert.equal(guardRequest(q,s,'chat',0),false);assert.equal(s.code,403)}});
test('reject invalid content type and huge request',()=>{for(const [h,code] of [[{'content-type':'text/plain'},415],[{'content-length':'5000000'},413]]){const [q,s]=make(h);assert.equal(guardRequest(q,s,'chat',0),false);assert.equal(s.code,code)}});
test('bound requests and reset window',()=>{const [q,s]=make({},'192.0.2.2');for(let i=0;i<5;i++)assert.equal(guardRequest(q,s,'imagine',100),true);assert.equal(guardRequest(q,s,'imagine',100),false);assert.equal(s.code,429);assert.equal(s.headers['Retry-After'],'60');assert.equal(guardRequest(q,s,'imagine',60100),true)});
test('allow Pinterest GET with no JSON body',()=>{const [q,s]=make();q.method='GET';delete q.headers['content-type'];assert.equal(guardRequest(q,s,'pinterest',0),true)});
