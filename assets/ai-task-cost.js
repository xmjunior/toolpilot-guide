/* ToolPilot: original, dependency-free batch cost model. No network requests. */
(function () {
  'use strict';
  const fields = [
    ['attempts', 'Total attempts (including retries)', 1, 1e9, 1],
    ['accepted', 'Distinct tasks accepted', 0, 1e9, 1],
    ['inputTokens', 'All billed input tokens', 0, 1e12, 1],
    ['inputRate', 'Effective input price ($ / million tokens)', 0, 1e6, 'any'],
    ['outputTokens', 'All billed output tokens', 0, 1e12, 1],
    ['outputRate', 'Effective output price ($ / million tokens)', 0, 1e6, 'any'],
    ['tools', 'Other cash costs for this batch ($)', 0, 1e9, 'any'],
    ['reviewMinutes', 'Active human review and correction (minutes)', 0, 1e9, 'any'],
    ['hourly', 'Human time value ($ / hour)', 0, 1e6, 'any'],
    ['elapsedMinutes', 'Elapsed batch time (minutes)', 0, 1e9, 'any']
  ];
  const example = {tasks:3,a:{attempts:5,accepted:2,inputTokens:30000,inputRate:2,outputTokens:5500,outputRate:10,tools:0,reviewMinutes:0,hourly:0,elapsedMinutes:3},b:{attempts:3,accepted:3,inputTokens:10000,inputRate:8,outputTokens:1150,outputRate:40,tools:0,reviewMinutes:0,hourly:0,elapsedMinutes:2}};
  function number(value, min, max, integer) {
    if (typeof value !== 'number' && typeof value !== 'string') return null;
    if (typeof value === 'string' && !/^[+]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(value.trim())) return null;
    const n = Number(value);
    return Number.isFinite(n) && n >= min && n <= max && (!integer || Number.isSafeInteger(n)) ? n : null;
  }
  function calculate(tasks, data) {
    tasks = number(tasks, 1, 1e9, true);
    if (tasks === null || !data || typeof data !== 'object') return null;
    const v = {};
    for (const [key, , min, max, step] of fields) {
      v[key] = number(data[key], min, max, step === 1);
      if (v[key] === null) return null;
    }
    if (v.attempts < tasks || v.accepted > tasks) return null;
    const tokenCost = v.inputTokens / 1e6 * v.inputRate + v.outputTokens / 1e6 * v.outputRate;
    const cashCost = tokenCost + v.tools;
    const reviewCost = v.reviewMinutes / 60 * v.hourly;
    const totalCost = cashCost + reviewCost;
    return {tasks,attempts:v.attempts,retries:v.attempts-tasks,accepted:v.accepted,acceptanceRate:v.accepted/tasks,tokenCost,cashCost,reviewCost,totalCost,perAccepted:v.accepted ? totalCost/v.accepted : null,elapsedMinutes:v.elapsedMinutes};
  }
  function money(n) {
    if (n === null) return 'N/A';
    if (n > 0 && (n < 1e-6 || n >= 1e12)) return '$' + n.toExponential(5);
    return '$' + n.toLocaleString('en-US',{maximumSignificantDigits:6});
  }
  function compareCosts(a,b) {
    if (!a || !b || a.perAccepted === null || b.perAccepted === null) return 'Not comparable: both options need valid inputs and at least one accepted task.';
    if (money(a.perAccepted) === money(b.perAccepted)) return 'Equal cost at the displayed precision. Compare acceptance and elapsed time as well.';
    const lower = a.perAccepted < b.perAccepted ? 'A' : 'B';
    return 'Option ' + lower + ' has a lower all-in cost per accepted task for these inputs. Also compare acceptance rate and elapsed time; cost alone does not establish the best model.';
  }
  function mount() {
    const doc = document;
    const form = doc.getElementById('tp-ai-form');
    if (!form || form.dataset.ready === 'true') return;
    const $ = id => doc.getElementById(id);
    const holder = $('tp-ai-fields');
    const shared = $('tp-ai-tasks');
    const outputs = $('tp-ai-results');
    const note = $('tp-ai-origin');
    const comparison = $('tp-ai-comparison');
    if (!holder || !shared || !outputs || !note || !comparison || !$('tp-ai-example')) return;
    form.dataset.ready = 'true';
    const inputs = {}, results = {};
    for (const side of ['a','b']) {
      const group = doc.createElement('fieldset');
      group.style.cssText = 'min-width:0;margin:0;padding:12px;border:1px solid #cbd9ed;border-radius:12px;overflow-wrap:anywhere';
      const legend = doc.createElement('legend');
      legend.textContent = 'Option ' + side.toUpperCase();
      group.appendChild(legend);
      inputs[side] = {};
      for (const [key, label, min, max, step] of fields) {
        const id = 'tp-ai-' + side + '-' + key;
        const title = doc.createElement('label');
        title.htmlFor = id; title.textContent = label;
        const el = doc.createElement('input');
        el.id=id; el.type='number'; el.min=String(min); el.max=String(max); el.step=String(step); el.required=true;
        inputs[side][key]=el;
        group.append(title,el);
      }
      holder.appendChild(group);
      const result = doc.createElement('div');
      result.className='tool-result'; result.style.cssText='min-width:0;overflow-wrap:anywhere';
      const heading=doc.createElement('h3'); heading.textContent='Option '+side.toUpperCase(); result.appendChild(heading);
      const data={};
      for (const [key,label] of [['total','Total cost'],['cash','Cash cost'],['review','Human review cost'],['accepted','Accepted tasks'],['retries','Retries beyond one attempt per task'],['time','Elapsed batch time'],['unit','Cost per accepted task']]) {
        const p=doc.createElement('p'); p.textContent=label+': ';
        const value=doc.createElement(key==='unit'?'strong':'span'); value.id='tp-ai-'+side+'-result-'+key;
        p.appendChild(value); result.appendChild(p); data[key]=value;
      }
      results[side]=data; outputs.appendChild(result);
    }
    function render() {
      const values={};
      for(const side of ['a','b']) {
        const r=calculate(shared.value,Object.fromEntries(Object.entries(inputs[side]).map(([key,el])=>[key,el.value])));
        values[side]=r;
        const out=results[side];
        const displayed=r ? {total:money(r.totalCost),cash:money(r.cashCost),review:money(r.reviewCost),accepted:r.accepted+'/'+r.tasks+' ('+(r.acceptanceRate*100).toFixed(1)+'%)',retries:String(r.retries),time:r.elapsedMinutes.toLocaleString('en-US',{maximumSignificantDigits:6})+' min',unit:r.perAccepted===null?'N/A — no accepted tasks':money(r.perAccepted)} : {total:'N/A',cash:'N/A',review:'N/A',accepted:'N/A',retries:'N/A',time:'N/A',unit:'Invalid or incomplete inputs'};
        for(const key of Object.keys(out)) out[key].textContent=displayed[key];
      }
      comparison.textContent=compareCosts(values.a,values.b);
    }
    function loadExample() {
      shared.value=String(example.tasks);
      for(const side of ['a','b']) for(const [key,el] of Object.entries(inputs[side])) el.value=String(example[side][key]);
      note.textContent='Fictional example — rates, attempts and outcomes are illustrative, not a model benchmark.';
      render();
    }
    form.addEventListener('input',()=>{note.textContent='User-entered assumptions or measurements — not independently verified by ToolPilot.';render();});
    form.addEventListener('submit',e=>{e.preventDefault();render();});
    $('tp-ai-example').addEventListener('click',loadExample);
    form.hidden=false;
    loadExample();
  }
  if(typeof module!=='undefined' && module.exports) module.exports={calculate,compareCosts,money,example};
  else if(typeof document!=='undefined') mount();
})();
