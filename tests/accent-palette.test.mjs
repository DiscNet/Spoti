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
