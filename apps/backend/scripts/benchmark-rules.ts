import { performance } from 'node:perf_hooks';
import { TrainingPreviewEngine } from '../src/modules/rules/engine/training-preview.engine';
const engine=new TrainingPreviewEngine();
for(const count of [10,50,100,500]) {
 const rules={id:'BENCHMARK',schemaVersion:'1.0',training:true,routeRequired:false,rules:Array.from({length:count},(_,i)=>({id:`R${String(i).padStart(4,'0')}`,source:'synthetic/benchmark',when:{eq:['active_sites',1]},effect:{type:'blocker',reason:'SYNTHETIC'}}))};
 const input={revision:1,effectiveAt:'2026-01-01T00:00:00Z',facts:{active_sites:0},sites:[],evidence:[]};
 for(let i=0;i<10;i++) engine.evaluate(rules,input);
 const iterations=100,start=performance.now();for(let i=0;i<iterations;i++) engine.evaluate(rules,input);const elapsed=performance.now()-start;
 process.stdout.write(JSON.stringify({rules:count,iterations,totalMs:Number(elapsed.toFixed(3)),meanMs:Number((elapsed/iterations).toFixed(3))})+'\n');
}
