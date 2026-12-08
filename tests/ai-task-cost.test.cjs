const test=require('node:test');
const assert=require('node:assert/strict');
const {calculate,compareCosts,money,example}=require('../assets/ai-task-cost.js');
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-10,`${a} != ${b}`);
const calc=(overrides={},tasks=3)=>calculate(tasks,{...example.a,...overrides});
test('fictional batch changes ordering despite higher rates',()=>{
  const a=calc(),b=calculate(3,example.b);near(a.totalCost,.115);near(b.totalCost,.126);near(a.perAccepted,.0575);near(b.perAccepted,.042);assert.equal(a.retries,2);assert.equal(b.retries,0);assert.match(compareCosts(a,b),/Option B/);
});
test('cash fees and active review time are included once',()=>{const a=calc({tools:.5,reviewMinutes:30,hourly:20,elapsedMinutes:50});near(a.cashCost,.615);near(a.reviewCost,10);near(a.totalCost,10.615);near(a.perAccepted,5.3075);assert.equal(a.elapsedMinutes,50);});
test('zero acceptance retains cost but no unit value or ranking',()=>{const a=calc({accepted:0});near(a.totalCost,.115);assert.equal(a.perAccepted,null);assert.match(compareCosts(a,calc()),/Not comparable/);});
test('zero cost with accepted tasks is valid, zero vs zero is equal',()=>{const a=calc({inputRate:0,outputRate:0});assert.equal(a.perAccepted,0);assert.match(compareCosts(a,a),/Equal/);assert.match(compareCosts(a,calc()),/Option A/);});
test('reject malformed, negative, missing and nonfinite values',()=>{for(const v of ['', ' ', null, undefined, Infinity, NaN, -1,'0x20','bad',true])assert.equal(calc({inputRate:v}),null);});
test('reject invalid task, attempt and acceptance counts',()=>{for(const v of [0,-1,1.2,1e9+1,''])assert.equal(calc({},v),null);for(const v of [0,2,3.5,1e9+1])assert.equal(calc({attempts:v}),null);for(const v of [-1,4,1.5])assert.equal(calc({accepted:v}),null);});
test('numeric strings, scientific notation and tiny costs are supported',()=>{const a=calc({inputTokens:'1',inputRate:'1e-4',outputTokens:0,outputRate:0,accepted:'1'});near(a.perAccepted,1e-10);assert.match(money(a.perAccepted),/e-10/);});
test('no false comparison when inputs invalid or display rounds to a tie',()=>{assert.match(compareCosts(null,calc()),/Not comparable/);assert.match(compareCosts({perAccepted:1.00000001},{perAccepted:1.00000002}),/Equal/);});
test('batch attempt volume cannot be lower than the distinct tasks',()=>{assert.equal(calc({attempts:5},6),null);});
test('all fields bounded, token quantities are integers',()=>{assert.equal(calc({inputTokens:1e12+1}),null);assert.equal(calc({outputTokens:1.1}),null);assert.equal(calc({tools:1e9+1}),null);assert.equal(calc({reviewMinutes:-1}),null);assert.equal(calc({elapsedMinutes:'oops'}),null);});
