// Codex Prism R9 · Modified 2026-12-30 · GPL-3.0-only · See NOTICE
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

test('rim and glint share a frame, sample in order, cancel and reschedule independently',()=>{
  const source=readFileSync(new URL('../src/runtime/optics/glass.js',import.meta.url),'utf8');
  const queue=new Map(), painted=[];
  let next=0;
  const broker=vm.runInNewContext(source+'\ncreatePointerFrames()',{
    requestAnimationFrame(fn){queue.set(next,fn);return next++;},
    cancelAnimationFrame(id){queue.delete(id);}
  });
  function draw(time) {
    assert.equal(queue.size,1);
    const [[id,cb]]=queue;
    queue.delete(id);
    cb(time);
  }
  const rim=t=>painted.push('rim'+t), glint=t=>painted.push('light'+t);
  broker.request('glint',glint);
  broker.request('rim',t=>{rim(t);broker.request('rim',rim);});
  draw(10);
  draw(20);
  assert.deepEqual(painted,['rim10','light10','rim20']);
  broker.request('rim',rim);
  broker.request('glint',glint);
  broker.cancel('rim');
  draw(30);
  assert.equal(painted.at(-1),'light30');
  broker.request('glint',glint);
  broker.request('rim',rim);
  broker.cancel('glint');
  broker.cancel('rim');
  assert.equal(queue.size,0);
});
