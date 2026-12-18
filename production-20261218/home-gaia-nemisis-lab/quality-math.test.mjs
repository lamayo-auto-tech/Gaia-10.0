import test from 'node:test';
import assert from 'node:assert/strict';
import {conversionForecast} from './quality-math.mjs';
test('conversion regression',()=>assert.deepEqual(conversionForecast({leads:120,responseRate:.25,purchaseRate:.2,unitCents:8000}),{respondents:30,sales:6,expectedRevenueCents:48000}));
test('zero leads',()=>assert.equal(conversionForecast({leads:0,responseRate:.25,purchaseRate:.2,unitCents:8000}).expectedRevenueCents,0));
test('invalid rate',()=>assert.throws(()=>conversionForecast({leads:120,responseRate:25,purchaseRate:.2,unitCents:8000}),RangeError));

test('unsafe revenue is rejected',async()=>{const {conversionForecast}=await import('./quality-math.mjs');assert.throws(()=>conversionForecast({leads:Number.MAX_SAFE_INTEGER,responseRate:1,purchaseRate:1,unitCents:2}),RangeError);});
