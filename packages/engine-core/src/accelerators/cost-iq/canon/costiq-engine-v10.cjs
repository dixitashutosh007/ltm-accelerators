'use strict';
const clamp=(n,a=0,b=100)=>Math.max(a,Math.min(b,n));
const arr=v=>Array.isArray(v)?v:(v==null||v===''?[]:[v]);
const find=(a,id)=>(a||[]).find(x=>x.id===id);
const hasAnswer=(answers,id)=>answers[id]!==undefined&&answers[id]!==null&&answers[id]!=='';
// A question or finding test with applicableWhen counts only when the footprint answer names the estate; an unanswered footprint means not applicable, so nothing is scored low for an estate the client may not have.
const applies=(x,answers)=>!x?.applicableWhen||arr(answers[x.applicableWhen.questionId]).some(v=>arr(x.applicableWhen.anyOf).includes(String(v)));
// Which questions a client is asked (settings.selection, shared with the page): the baseline sections, the sections of the chosen focus
// areas, and every question gated on the footprint, when the footprint names its estate. Null when no areas are given (all questions).
// A question marked shownWith 'area' (methodology 8.0.0) still needs the footprint, but appears only when its area is chosen.
const gatedOnFootprint=q=>q.applicableWhen?.questionId==='CORE-01'&&q.shownWith!=='area';
function shownQuestionIds(config,selectedAreas,answers){
 const sel=config.settings?.selection;if(!sel||!Array.isArray(selectedAreas))return null;
 const secs=new Set(sel.baselineSections);for(const a of selectedAreas)for(const s of sel.areas?.[a]||[])secs.add(s);
 return new Set((config.questions||[]).filter(q=>(secs.has(q.section)||gatedOnFootprint(q))&&applies(q,answers)).map(q=>q.id));
}
const signalOnly=q=>q.signalOnly||['signal-only','hypothesis-signal','tradeoff-signal','constraint-signal'].includes(q.scoring?.method);
// The lowest score a scored question can give, which is what "Don't know" and a shown question left blank count as (scorecard area 3:
// Unknown is offered and counts as risk; area 5: missing answers never flatter). Null for a question that is not scored.
function lowestScore(q){
 if(signalOnly(q))return null;const s=q.scoring||{};
 if(s.defaultMap&&Object.keys(s.defaultMap).length)return clamp(Math.min(...Object.values(s.defaultMap).map(Number)));
 if(s.method==='evidence-combination')return clamp(Number(s.noneScore??0));
 if(s.method==='scale'||s.scaleMax!=null||['direct-0-100','invert-0-100','range-band','band-0-100'].includes(s.normalize))return 0;
 return null;
}
function scoreQuestion(q,a,overrides={}){
 if(!hasAnswer({x:a},'x'))return null;
 if(signalOnly(q))return null;
 const o=overrides[q.id],s=q.scoring||{};
 if(a==='UNKNOWN'&&!(s.defaultMap&&Object.prototype.hasOwnProperty.call(s.defaultMap,'UNKNOWN')))return lowestScore(q);
 if(o?.method==='scale'||s.method==='scale'||s.scaleMax!=null){const n=Number(a),max=Number(o?.scaleMax||s.scaleMax||5),direction=o?.direction||s.direction;if(!Number.isFinite(n)||max<=1)return null;const p=(n-1)/(max-1)*100;return clamp(direction==='invert'?100-p:p);}
 // 9.0.0: a multi-select scored by which combination of evidence is chosen, never by how many options; and a percentage scored on a band.
 if(s.method==='evidence-combination'){const v=arr(a).map(String);if(v.includes('UNKNOWN'))return lowestScore(q);if(v.includes(String(s.noneOption)))return clamp(Number(s.noneScore??0));const n=arr(s.groups).filter(g=>arr(g).some(x=>v.includes(String(x)))).length;return clamp(Number(arr(s.scores)[n]));}
 if(s.normalize==='band-0-100'){const n=Number(a),[lo,hi]=arr(s.band).map(Number);if(!Number.isFinite(n)||!(hi>lo))return null;return clamp((n-lo)/(hi-lo)*100);}
 if(s.normalize==='direct-0-100')return clamp(Number(a));
 if(s.normalize==='invert-0-100')return clamp(100-Number(a));
 if(s.normalize==='range-band')return typeof a==='number'?clamp(a):null;
 if(s.defaultMap&&Object.prototype.hasOwnProperty.call(s.defaultMap,String(a)))return clamp(Number(s.defaultMap[String(a)]));
 return null;
}
// `answered` counts real answers ("Don't know" included); `unanswered` counts shown questions left blank, scored as "Don't know".
// Without `shown` (no focus areas given) blanks are skipped, as before: the engine cannot tell which questions were asked.
// Methodology 9.0.0 (settings.scoring.model 'weighted'): each question carries its tier's weight, times any modifier that applies
// (bounded); "Don't know" or a blank shown question scores the lowest on a critical question and is left out elsewhere (it lowers
// coverage instead); a dimension needs minimumWeight answered to be scored; a critical question at 0 caps its dimension.
const meets=(c,answers)=>c.anyOf?arr(answers[c.questionId]).some(v=>arr(c.anyOf).includes(String(v))):c.atLeast!=null?hasAnswer(answers,c.questionId)&&Number(answers[c.questionId])>=Number(c.atLeast):false;
function questionFactors(sc,answers){const f={},applied=[];for(const m of sc.modifiers||[]){if(!arr(m.when?.any).some(c=>meets(c,answers)))continue;applied.push(m.id);for(const id of m.questions||[])f[id]=(f[id]||1)*Number(m.factor);}const [lo,hi]=sc.factorBounds||[0.75,1.5];for(const k in f)f[k]=Math.min(hi,Math.max(lo,f[k]));return{factors:f,applied};}
// Methodology 9.1.0: settings.scoring is a registry of named methods; `method` names the method of record. A run may name another
// registered method; a name that is not registered is refused, never replaced by the default. Banks before 9.1.0 carry one
// unnamed method (9.0.0: model 'weighted') or none (equal weights).
function scoringMethod(config,id=null){
 const sc=config.settings?.scoring;
 if(!sc?.methods){if(id!=null)throw new Error(`scoring method ${id} is not registered in this bank`);return sc?.model==='weighted'?{...sc,id:null}:{id:null,model:'equal'};}
 const key=id??sc.method,m=Object.prototype.hasOwnProperty.call(sc.methods,key)?sc.methods[key]:null;
 if(!m)throw new Error(`scoring method ${key} is not registered in this bank`);
 if(m.model!=='weighted'&&m.model!=='equal')throw new Error(`scoring method ${key} has an unknown model: ${m.model}`);
 return{...m,id:key};
}
function weightedDimensions(config,answers,overrides,shown,sc){
 const {factors}=questionFactors(sc,answers),tw=sc.tierWeights||{};
 const ds=(config.dimensions||[]).map(d=>({...d,score:null,answered:0,unanswered:0,weightAnswered:0,weightShown:0,criticalGaps:[],capped:false})),m=new Map(ds.map(d=>[d.id,d])),acc=new Map();
 for(const q of config.questions||[]){
  const tier=q.scoring?.weightTier;if(!tier||!applies(q,answers))continue;
  const isShown=shown?shown.has(q.id):hasAnswer(answers,q.id);if(!isShown)continue;
  const w=Number(tw[tier]||1)*(factors[q.id]||1),critical=tier==='critical';
  const a=answers[q.id],blank=!hasAnswer(answers,q.id),unknown=blank||a==='UNKNOWN'||(Array.isArray(a)&&a.includes('UNKNOWN'));
  let s=unknown?(critical?lowestScore(q):null):scoreQuestion(q,a,overrides);
  if(!unknown&&s===null)continue;
  for(const id of q.scoring?.dimensionIds||[]){const d=m.get(id);if(!d)continue;d.weightShown+=w;
   if(blank)d.unanswered++;else d.answered++;
   if(s===null)continue;if(!unknown)d.weightAnswered+=w;
   const x=acc.get(id)||{sw:0,w:0};x.sw+=w*s;x.w+=w;acc.set(id,x);
   if(critical&&s===0){d.capped=true;d.criticalGaps.push(q.id);}}
 }
 const cap=Number(sc.criticalGapCap??100),min=Number(sc.minimumWeight??0);
 return ds.map(d=>{const x=acc.get(d.id);let score=x&&x.w>=min&&x.w>0?x.sw/x.w:null;if(score!==null&&d.capped)score=Math.min(score,cap);
  return{...d,score:score===null?null:Math.round(score),weightAnswered:Math.round(d.weightAnswered*100)/100,weightShown:Math.round(d.weightShown*100)/100};});
}
function dimensions(config,answers,overrides={},shown=null,method=null){
 const sm=scoringMethod(config,method);if(sm.model==='weighted')return weightedDimensions(config,answers,overrides,shown,sm);
 const ds=(config.dimensions||[]).map(d=>({...d,score:null,answered:0,unanswered:0})),m=new Map(ds.map(d=>[d.id,d]));
 for(const q of config.questions||[]){if(!applies(q,answers))continue;let s=scoreQuestion(q,answers[q.id],overrides),blank=false;if(s===null&&shown&&shown.has(q.id)&&!hasAnswer(answers,q.id)){s=lowestScore(q);blank=true;}if(s===null)continue;for(const id of q.scoring?.dimensionIds||[]){const d=m.get(id);if(d){d._sum=(d._sum||0)+s;d._n=(d._n||0)+1;if(blank)d.unanswered++;else d.answered++;}}}
 return ds.map(({_sum,_n,...d})=>({...d,score:_n?Math.round(_sum/_n):null}));
}
function headline(ds,type){const x=ds.filter(d=>d.type===type&&d.score!==null),w=x.reduce((n,d)=>n+(+d.weight||1),0);return w?Math.round(x.reduce((n,d)=>n+d.score*(+d.weight||1),0)/w):null;}
function evidenceState(config,answers,findings,gates={},shown=null){
 const required=(config.questions||[]).filter(q=>q.required!==false&&q.active!==false&&applies(q,answers)&&(!shown||shown.has(q.id)));const answered=required.filter(q=>hasAnswer(answers,q.id));
 const completeness=Math.round(answered.length/Math.max(1,required.length)*100),findingEvidence={};
 for(const f of findings){const gate=gates.findingGates?.[f.id];const req=arr(gate?.evidenceRequired);const present=req.filter(e=>arr(answers._evidence?.[f.id]).map(String).includes(e));const missing=req.filter(e=>!present.includes(e));findingEvidence[f.id]={required:req,present,missing,sufficient:missing.length===0};}
 return {assessmentCompleteness:completeness,confidence:completeness>=90?'high':completeness>=70?'medium':'low',findingEvidence};
}
function opportunity(findings,gates,evidence,feasibility={}){return findings.map(f=>{const g=gates.findingGates?.[f.id];if(!g)return{findingId:f.id,economic:{status:'not-configured'},practical:{status:'not-configured'}};const ev=evidence.findingEvidence[f.id]||{sufficient:false,missing:g.evidenceRequired||[]};const economic=ev.sufficient?{status:'evidence-supplied',quantificationAllowed:true,label:'Evidence supplied as recorded by the consultant; not audited by LTM'}:{status:'evidence-required',quantificationAllowed:false,missingEvidence:ev.missing};const factors=g.feasibilityFactors||[],supplied=feasibility[f.id]||{},missing=factors.filter(x=>supplied[x]===undefined||supplied[x]===null||supplied[x]==='');const practical=ev.sufficient&&missing.length===0?{status:'feasibility-validated',quantificationAllowed:true,feasibility:supplied}:{status:'feasibility-required',quantificationAllowed:false,missingFactors:missing};return{findingId:f.id,economic,practical,recommendationIds:g.recommendationIds||f.recommendationIds||[],doubleCountingProtected:true};});}
// What the weighted model did for this assessment (9.0.0): the modifiers applied, the share of the diagnostic weight answered, and the
// critical gaps that capped a dimension. The equal model (earlier banks) reports only its name.
function scoringSummary(config,answers,ds,method=null){
 const sc=scoringMethod(config,method),named=sc.id?{method:{id:sc.id,name:sc.name}}:{};if(sc.model!=='weighted')return{model:'equal',...named};
 const cov=t=>{const x=ds.filter(d=>d.type===t),s=x.reduce((n,d)=>n+d.weightShown,0);return s?Math.round(x.reduce((n,d)=>n+d.weightAnswered,0)/s*100):null;};
 const gaps=new Map();for(const d of ds)for(const q of d.criticalGaps||[])gaps.set(q,[...(gaps.get(q)||[]),d.id]);
 return{model:'weighted',...named,criticalGapCap:sc.criticalGapCap,minimumWeight:sc.minimumWeight,modifiers:questionFactors(sc,answers).applied,coverage:{cost:cov('cost'),value:cov('value')},criticalGaps:[...gaps].map(([questionId,dimensionIds])=>({questionId,dimensionIds}))};
}
function evaluate(config,{calibration=null,opportunityGates=null,answers={},selectedAreas=null,options={},feasibility={}}={}){
 const method=options.scoringMethod??null,shown=shownQuestionIds(config,selectedAreas,answers),ds=dimensions(config,answers,{},shown,method),findings=[];
 for(const [fid,tests] of Object.entries(calibration?.findingActivation||{})){const hits=tests.filter(t=>{if(!applies(t,answers))return false;const a=answers[t.questionId];if(!hasAnswer(answers,t.questionId))return false;return t.type==='option'?arr(a).some(x=>arr(t.triggerOptions).includes(String(x))):t.operator==='lt'?Number(a)<Number(t.value):t.operator==='gt'?Number(a)>Number(t.value):arr(t.triggerAnswers).includes(Number(a));});const f=find(config.findings,fid);if(f&&hits.length)findings.push({...f,activation:{type:'calibrated',evidenceSignals:hits}});}
 const rec=[...new Set(findings.flatMap(f=>f.recommendationIds||[]))].map(id=>find(config.recommendations,id)).filter(Boolean);
 const suppliedEvidence=options.evidence||answers._evidence||{};const evidenceAnswers={...answers,_evidence:suppliedEvidence};const evidence=evidenceState(config,evidenceAnswers,findings,opportunityGates||{},shown);const ops=opportunity(findings,opportunityGates||{},evidence,options.feasibilityEvidence||feasibility);
 const scoring=scoringSummary(config,answers,ds,method);
 return{methodology:{baseline:config.manifest?.masterVersion||null,engine:'Cost IQ v10 Phase A Unified Engine'},scoring,dimensions:ds,headlines:{costIQ:headline(ds,'cost'),valueIQ:headline(ds,'value')},evidence,findings,recommendations:rec,opportunities:ops,safeguards:{signalOnlyExcluded:true,hypothesisExcluded:true,genericThresholdFindingActivation:false,economicPracticalSeparated:true}};
}
module.exports={scoringMethod,shownQuestionIds,scoreQuestion,lowestScore,dimensions,evidenceState,opportunity,evaluate};
