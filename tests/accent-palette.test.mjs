import test from 'node:test';
import assert from 'node:assert/strict';
import {accentColor,rewriteAccentCSS} from '../scripts/accent-palette.mjs';
test('accent preserves alpha and excludes warning, success and neutral colors',()=>{
 assert.equal(accentColor('#a32838','green'),null);assert.equal(accentColor('#71c3a1','wine'),null);assert.equal(accentColor('#ffffff','green'),null);
 assert.match(accentColor('#7041a680','green'),/^rgba\(\d+,\d+,\d+,0\.502\)$/);
 assert.notEqual(accentColor('#7041a6','green'),accentColor('#7041a6','wine'));
});
test('CSS preserves selectors, images and fallback colors',()=>{
 const tokens=new Map(),css=rewriteAccentCSS('#abc{color:#7041a6;background:url("/a#7041a6.png");border-color:rgb(42 19 67 / .58)}',tokens);
 assert.ok(css.startsWith('#abc{'));assert.ok(css.includes('url("/a#7041a6.png")'));assert.ok(css.includes(',#7041a6)'));assert.equal(tokens.size,2);
});

test('mixed image and gradient layers recolor without modifying image URLs',()=>{
 const tokens=new Map();
 const source='.record-surface{background:conic-gradient(#1f0c39a0,#dba0ff85),repeating-radial-gradient(circle,#f5d6ff25 0 1px,transparent 3px),url("/assets/vinyl.webp") center/cover;/* optical rim */border-color:#a66be2;filter:drop-shadow(0 0 8px #b58ae9)}';
 const css=rewriteAccentCSS(source,tokens);
 assert.ok(css.includes('url("/assets/vinyl.webp") center/cover'));
 assert.ok(css.includes('conic-gradient(var('));assert.ok(css.includes('repeating-radial-gradient(circle,var('));
 assert.ok(css.includes('/* optical rim */border-color:var('));assert.ok(css.includes('drop-shadow(0 0 8px var('));
 assert.equal(tokens.size,5);
 const protectedCSS='.art{background:url("data:image/svg+xml,%23abc") ,linear-gradient(#dba0ff,#a66be2);content:"#a66be2";}';
 const protectedResult=rewriteAccentCSS(protectedCSS,new Map());
 assert.ok(protectedResult.includes('url("data:image/svg+xml,%23abc")'));assert.ok(protectedResult.includes('content:"#a66be2"'));
});
test('literal violet fallbacks remain unchanged for the default palette',()=>{
 const tokens=new Map(),value=rewriteAccentCSS('.sample{background:url(/asset\\)name.png),#52228e}',tokens);
 assert.ok(value.includes('url(/asset\\)name.png)'));assert.ok(value.includes(',#52228e)'));assert.equal(tokens.size,1);
});
