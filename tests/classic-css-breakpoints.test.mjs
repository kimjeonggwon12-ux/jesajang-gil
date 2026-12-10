import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import postcss from '../next-app/node_modules/postcss/lib/postcss.mjs';

test('원본 모바일 문의 줄바꿈은 PC에 적용되지 않는다',()=>{
  const original=readFileSync(new URL('../app.html',import.meta.url),'utf8');
  assert.match(original,/html:not\(\.pz-dk\) #sec-calendar #pzCalCtc/);
  const css=postcss.parse(readFileSync(new URL('../next-app/app/classic-extracted.css',import.meta.url),'utf8'));
  const wrapping=[];
  css.walkRules('.classic-ui #sec-calendar #pzCalCtc',rule=>{
    if(!rule.nodes.some(node=>node.prop==='order'&&node.value==='3'))return;
    const media=[];
    for(let p=rule.parent;p;p=p.parent)if(p.type==='atrule'&&p.name==='media')media.push(p.params);
    wrapping.push(media);
  });
  assert.equal(wrapping.length,1);
  assert.deepEqual(wrapping[0],['(max-width: 1023px)']);
});

test('활동 축하창은 바닥 시트 폭을 거치지 않고 화면 폭을 한 번만 줄인다',()=>{
  const component=readFileSync(new URL('../next-app/components/activities/ActivityStageNotice.tsx',import.meta.url),'utf8');
  const classes=component.match(/<dialog className="([^"]+)"/)?.[1].split(/\s+/);
  assert.ok(classes?.includes('activity-stage-notice'));
  assert.ok(!classes.includes('modal'));

  const css=postcss.parse(readFileSync(new URL('../next-app/app/classic-presentation.css',import.meta.url),'utf8'));
  function rule(selector){
    const matches=[];
    css.walkRules(node=>{if(node.selector===selector)matches.push(node);});
    return matches;
  }
  const properties=node=>Object.fromEntries(node.nodes.map(({prop,value})=>[prop,value]));
  const frame=properties(rule('.classic-ui dialog.activity-stage-notice')[0]);
  assert.equal(frame.width,'100vw');
  assert.equal(frame.height,'100dvh');
  assert.equal(frame['max-width'],'none');
  assert.equal(frame.padding,'0');
  assert.equal(frame.border,'0');
  assert.equal(frame.background,'transparent');
  const [small,wide]=rule('.activity-stage-card');
  assert.equal(properties(small).width,'91.666667%');
  assert.equal(properties(small)['max-width'],'512px');
  assert.equal(wide.parent.params,'(min-width:1024px)');
  assert.equal(properties(wide)['max-width'],'640px');
});
