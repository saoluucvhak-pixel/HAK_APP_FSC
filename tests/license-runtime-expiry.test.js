'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {GiayPhep} = require('../src/giayphep');
test('runtime expiry and warnings for already verified license state', () => {
  const end=1800000000, day=86400000;
  let now=end*1000-31*day;
  const gp=new GiayPhep({dir:'.',product:'com.hakgroup.hakqn',now:()=>now});
  // Simulate state after cryptographic verification, not a substitute for signature tests.
  gp.trangThai={valid:true,expiresAt:end,config:{test:true}};
  assert.equal(gp.status().warningDays,null);
  for(const d of [30,15,7,3,1]) {
    now=end*1000-d*day;
    assert.equal(gp.valid,true);
    assert.equal(gp.status().daysRemaining,d);
    assert.equal(gp.status().warningDays,d);
  }
  now=end*1000-1;
  assert.equal(gp.valid,true);
  now=end*1000;
  assert.equal(gp.valid,false);
  assert.equal(gp.status().code,'EXPIRED');
  assert.equal(gp.status().daysRemaining,0);
  assert.equal(gp.config,null);
  now-=day;
  assert.equal(gp.valid,false,'expired in-memory state must not revive automatically');
});
test('QA bypass retains existing behavior without expiry',()=>{
  const gp=new GiayPhep({dir:'.',product:'test',bypass:true});
  assert.equal(gp.valid,true);
  assert.equal(gp.status().warningDays,null);
});
