/**
 * PULSE Trainer PP v1: a local estimate, never official osu! performance points.
 * Difficulty uses the mania column/overall strain and hold overlap model, with
 * 400 ms section peaks. The 320-weighted accuracy curve follows the public mania
 * calculator; trainer hold judgments, sorting and supported mods differ.
 * References checked 2026-12-08:
 * https://github.com/ppy/osu/tree/master/osu.Game.Rulesets.Mania/Difficulty
 * https://github.com/ppy/osu/blob/master/osu.Game/Rulesets/Difficulty/Skills/StrainSkill.cs
 * https://osu.ppy.sh/wiki/en/Performance_points#weightage-system
 *
 * Algorithm adapted from osu! (Copyright (c) 2025 ppy Pty Ltd <contact@ppy.sh>).
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 * The above copyright notice and this permission notice shall be included in
 * all copies or substantial portions of the Software.
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
 * THE SOFTWARE.
 */
import {lazerWindows} from './core.mjs';

export const PP_MODEL='pulse-mania-pp-v1';
export const PP_LABEL='Trainer PP';
export const PP_HELP='Local estimate based on mania strain and 320-weighted judgments. Full manual lazer runs at map OD count; practice, drills, partial runs, autoplay, replay and No Holds do not. Best play per chart counts, weighted 100%, 95%, 90.25%… This is separate from official osu! PP and rankings.';
export const PP_SOURCES={performance:'https://github.com/ppy/osu/blob/master/osu.Game.Rulesets.Mania/Difficulty/ManiaPerformanceCalculator.cs',difficulty:'https://github.com/ppy/osu/tree/master/osu.Game.Rulesets.Mania/Difficulty',weighting:'https://osu.ppy.sh/wiki/en/Performance_points#weightage-system'};

const bound=(n,a,b)=>Math.max(a,Math.min(b,n));
const finite=(n,fallback=0)=>Number.isFinite(Number(n))?Number(n):fallback;
const decay=(strain,ms,base)=>strain*Math.pow(base,Math.max(0,ms)/1000);
const ratings=new WeakMap();
const zeroRating=rate=>({model:PP_MODEL,stars:0,maxPP:0,notes:0,judgments:0,rate,duration:0});
const rateValue=value=>bound(finite(value,1),.25,2.5);

function chartNotes(chart,noLN){
 const keys=bound(Math.round(finite(chart?.keys,4)),1,10);
 return (Array.isArray(chart?.notes)?chart.notes:[]).filter(n=>n&&Number.isFinite(n.t)&&Number.isFinite(n.end)&&n.t>=0&&n.t<=86400&&n.end>=n.t&&n.end<=86400&&Number.isInteger(n.lane)&&n.lane>=0&&n.lane<keys).map(n=>({t:n.t,end:noLN?n.t:n.end,lane:n.lane})).sort((a,b)=>a.t-b.t);
}

/** 320-weighted mania performance accuracy, distinct from the displayed score accuracy. */
export function ppAccuracy(counts){
 if(!Array.isArray(counts)||counts.length!==6||counts.some(n=>!Number.isSafeInteger(n)||n<0||n>10000000))return 0;
 const total=counts.reduce((a,b)=>a+b,0);if(!total)return 0;
 return bound(counts.reduce((sum,n,i)=>sum+n*[320,300,200,100,50,0][i],0)/(total*320),0,1);
}

/** No extra combo multiplier: misses already reduce the weighted accuracy. */
export function ppFromCounts(stars,counts,{noFail=false}={}){
 const total=Array.isArray(counts)?counts.reduce((a,n)=>a+finite(n),0):0,accuracy=ppAccuracy(counts);
 if(!Number.isFinite(stars)||stars<=0||total<=0)return 0;
 const value=8*Math.pow(Math.max(stars-.15,.05),2.2)*Math.max(0,5*accuracy-4)*(1+.1*Math.min(1,total/1500))*(noFail?.75:1);
 return Number.isFinite(value)?value:0;
}

/**
 * rateChart(chart,{rate=1,noLN=false}) -> {stars,maxPP,notes,judgments,rate,duration}.
 * Pass immutable chart objects: ratings are cached by object and rate/mod choice.
 */
export function rateChart(chart,{rate=1,noLN=false}={}){
 rate=rateValue(rate);if(!chart||typeof chart!=='object')return zeroRating(rate);
 const key=rate+':'+!!noLN;let cache=ratings.get(chart);if(cache?.has(key))return cache.get(key);
 const notes=chartNotes(chart,noLN);if(!notes.length)return zeroRating(rate);
 const keys=bound(Math.round(finite(chart.keys,4)),1,10),individual=Array(keys).fill(0),previous=Array(keys).fill(null),peaks=[];
 let overall=1,highest=0,peak=0,sectionEnd=0,lastTime=notes[0].t/rate*1000,judgments=notes.length+notes.filter(n=>n.end>n.t).length;
 for(let i=1;i<notes.length;i++){
  const note=notes[i],time=note.t/rate*1000,end=note.end/rate*1000,delta=time-lastTime;
  if(i===1)sectionEnd=Math.ceil(time/400)*400;
  let sections=0;
  while(time>sectionEnd){
   if(peak>0)peaks.push(peak);
   peak=decay(highest,sectionEnd-lastTime,.125)+decay(overall,sectionEnd-lastTime,.3);sectionEnd+=400;
   // After 200 seconds of silence, residual strain is below floating-point
   // relevance. Avoid unbounded work on a corrupt or deliberately sparse map.
   if(++sections>500){sectionEnd=Math.ceil(time/400)*400;peak=0;break}
  }
  let holdFactor=1,overlap=false,closest=Math.abs(end-time);
  for(const prior of previous){if(!prior)continue;
   if(prior.end>end+1&&time>prior.time+1)holdFactor=1.25;
   if(prior.end>time+1&&end>prior.end+1&&time>prior.time+1)overlap=true;
   closest=Math.min(closest,Math.abs(end-prior.end));
  }
  const columnTime=previous[note.lane]?.time??0;
  individual[note.lane]=decay(individual[note.lane],time-columnTime,.125)+2*holdFactor;
  highest=delta<=1?Math.max(highest,individual[note.lane]):individual[note.lane];
  const release=overlap?1/(1+Math.exp(-.27*(closest-30))):0;
  overall=decay(overall,delta,.3)+(1+release)*holdFactor;
  peak=Math.max(peak,highest+overall);previous[note.lane]={time,end};lastTime=time;
 }
 if(peak>0)peaks.push(peak);
 peaks.sort((a,b)=>b-a);let weight=1,difficulty=0;for(const p of peaks){difficulty+=p*weight;weight*=.9;if(weight<1e-12)break}
 const stars=difficulty*.018,result={model:PP_MODEL,stars,maxPP:ppFromCounts(stars,[judgments,0,0,0,0,0]),notes:notes.length,judgments,rate,duration:(notes.reduce((end,n)=>Math.max(end,n.end),0)-notes[0].t)/rate};
 if(!cache){cache=new Map();ratings.set(chart,cache)}cache.set(key,result);return result;
}

/** Returns an estimate for results plus a reason when it cannot affect the profile. */
export function performanceForRecord(chart,record={}){
 const difficulty=rateChart(chart,{rate:record.rate,noLN:record.noLN}),counts=record.counts,total=Array.isArray(counts)?counts.reduce((sum,n)=>sum+finite(n),0):0;
 let reason='';
 if(!chart||!difficulty.notes)reason='Chart unavailable';
 else if(record.playbackOnly||record.mode==='auto'||record.mode==='replay')reason='Playback only';
 else if(record.aborted)reason='Incomplete run';
 else if(record.practice||finite(record.start)>0)reason='Practice run';
 else if(chart.generated)reason='Generated drill';
 else if(record.noLN)reason='No Holds modifier';
 else if(record.ruleset!=='lazer'||record.odMode&&record.odMode!=='map')reason='Use lazer timing at map OD';
 else if(!Number.isFinite(record.rate)||record.rate<.25||record.rate>2.5)reason='Invalid playback rate';
 else if(!Array.isArray(counts)||counts.length!==6||counts.some(n=>!Number.isSafeInteger(n)||n<0||n>10000000)||total!==difficulty.judgments)reason='Incomplete judgment data';
 else if(!Array.isArray(record.windows)||record.windows.length!==5||record.windows.some((w,i)=>!Number.isFinite(w)||Math.abs(w-lazerWindows(chart.od,record.rate)[i])>.01))reason='Use lazer timing at map OD';
 else if(Number.isFinite(record.end)&&record.end<finite(chart.duration)-.01)reason='Practice run';
 const pp=ppFromCounts(difficulty.stars,counts,{noFail:record.noFail===true});
 return{model:PP_MODEL,pp,stars:difficulty.stars,maxPP:difficulty.maxPP*(record.noFail===true?.75:1),accuracy:ppAccuracy(counts)*100,eligible:!reason,reason,judgments:difficulty.judgments};
}

/** Best eligible manual score per chart, with descending 0.95^rank weights. */
export function aggregatePerformance(scores=[],charts=[]){
 const lookup=charts instanceof Map?charts:new Map((Array.isArray(charts)?charts:[]).map(c=>[c.id,c])),best=new Map();
 for(const record of Array.isArray(scores)?scores:[]){
  if(!record||typeof record.chartId!=='string')continue;
  const result=performanceForRecord(lookup.get(record.chartId),record);if(!result.eligible||result.pp<=0)continue;
  const candidate={...result,record,chart:lookup.get(record.chartId)};
  if(!best.has(record.chartId)||candidate.pp>best.get(record.chartId).pp)best.set(record.chartId,candidate);
 }
 const top=[...best.values()].sort((a,b)=>b.pp-a.pp).map((play,i)=>({...play,rank:i+1,weight:Math.pow(.95,i),weightedPP:play.pp*Math.pow(.95,i)}));
 return{model:PP_MODEL,total:top.reduce((sum,play)=>sum+play.weightedPP,0),best:top[0]?.pp||0,maps:top.length,top};
}
