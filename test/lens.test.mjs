/* Codex Prism R6 · Added 2026-12-26 · GPL-3.0-only · See NOTICE */
/* Codex Prism · GPL-3.0-only · pixel-equivalence checks for rounded lenses. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {createHash} from 'node:crypto';

test('liquid glass preserves every RGBA byte in the original displacement maps',()=>{
  // Hash unencoded bytes so this remains independent of PNG encoder versions.
  let pixels;
  const doc={createElement(){
    return {getContext(){return {
      createImageData(w,h){return {data:new Uint8ClampedArray(w*h*4)};},
      putImageData(image){pixels=image.data;}
    };},toDataURL(){return createHash('sha256').update(pixels).digest('hex');}};
  }};
  const src=fs.readFileSync(new URL('../src/runtime/optics/glass.js',import.meta.url),'utf8');
  const lens=vm.runInNewContext(src+'\nlensMap',{doc});
  for(const [w,h,r,expected] of [
    [4,4,10,'dde0895bc5f7cbff7332035dd8f8db482ec1513625efe5d297470294ed26ee69'],
    [77,49,10,'6ef5d851d9cef6fdcfe281d09767ae57e145de8305395249391588b166ad5754'],
    [736,98,18,'6d6e27a1fcebc082e2dd73e76e207e740232c51b705dc8ca279b59649abf9995'],
    [513,220,23.5,'4ab13842c8ed804c6d4818b64478fe03d05f8b4079bb34de701a9db7d7071560'],
    [120,370,24,'114db989aeb201608faa15a759f2db25fca9772c26f0197a7153a886b28f5557'],
    [1386,320,99,'1a0b0632c69df03516028feacd0f8b771cec53b958d5aca25aea0c62e63b8327']
  ])assert.equal(lens(w,h,r),expected,[w,h,r].join('/'));
});
