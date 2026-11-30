import assert from 'node:assert/strict';
import test from 'node:test';
import {giftCatalog,giftMarkup,GOLD_GIFT} from '../server/gold-gift.ts';
import {validateBooking,chicagoDay} from '../server/bookings.ts';
import config from '../server/business-defaults.json' with {type:'json'};
const tpl='<!--gold-gift-banner--><!--gold-gift-option-->';
const data={request_reference:'BL-TEST-GIFT0000',name:'Test owner',phone:'3125550199',service:GOLD_GIFT,size:'0',window:'flexible'};
test('Chicago December gift asks for details without starting billing',()=>{
 for(const instant of ['2026-12-01T05:59:59Z','2027-01-01T06:00:00Z']){
  const day=chicagoDay(new Date(instant));
  assert.equal(giftMarkup(tpl,giftCatalog(config,day)),'');
  assert.throws(()=>validateBooking(data,day));
 }
 for(const instant of ['2026-12-01T06:00:00Z','2027-01-01T05:59:59Z']){
  const day=chicagoDay(new Date(instant));assert.match(giftMarkup(tpl,giftCatalog(config,day)),/Request a Gold gift/);
  const item=validateBooking(data,day);assert.match(item.menuEstimate,/Gift inquiry/);
  assert.throws(()=>validateBooking({...data,coupon:'BUBBLE20'},day));
 }
 const off=structuredClone(config);off.services['Gold Monthly'].enabled=false;
 assert.equal(giftMarkup(tpl,giftCatalog(off,'2026-12-15')),'');
 assert.throws(()=>validateBooking(data,'2026-12-15',off));
});
