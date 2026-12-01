"""Creative experiment specification, transparent analysis and evidence-driven decisions."""
import math, json, hashlib

def integer(value, name):
    if isinstance(value,bool) or not isinstance(value,int): raise ValueError(f'{name} must be an integer')
    return value

def power_n(p, delta, power_z=.841621, alpha_z=1.959964):
    q=p+delta
    if not 0<p<q<1: raise ValueError('Baseline and expected lift must give probabilities in (0,1).')
    avg=(p+q)/2
    return math.ceil((alpha_z*math.sqrt(2*avg*(1-avg))+power_z*math.sqrt(p*(1-p)+q*(1-q)))**2/delta**2)

def wilson(k,n):
    z=1.959964; p=k/n; d=1+z*z/n; m=(p+z*z/(2*n))/d; h=z*math.sqrt(p*(1-p)/n+z*z/(4*n*n))/d
    return max(0,m-h),min(1,m+h)

def create_plan(question,idea,baseline=.2,lift=.1):
    baseline=float(baseline); lift=float(lift); n=power_n(baseline,lift)
    title=str(idea.get('title','Concept'))[:200]; claim=str(idea.get('claim',''))[:1500]
    creative=idea.get('creative') or {}
    if not isinstance(creative,dict): creative={}
    a=str(creative.get('control','Current offer: standard product information and ordinary listing experience.'))[:500]
    b=str(creative.get('treatment','New offer: '+claim))[:500]
    plan={'title':title,'objective':question,'hypothesis':claim,'evidence_ids':idea.get('evidence_ids',[]),'audience':str(creative.get('audience','Eligible customers who considered a purchase in this category recently.'))[:400], 'variants':{'A':a,'B':b},'primary_metric':'Binary, voluntary concept opt-in after randomized monadic exposure (not a purchase or actual conversion).','design':'One response per eligible participant; 1:1 random assignment; identical price, visual assets, offer, exposure and CTA except the tested concept. Collect the binary outcome before preference questions. Do not exclude observations after seeing outcomes.','baseline_rate':baseline,'minimum_lift':lift,'target_per_arm':n,'alpha':.05,'power':.8,'questions':['Have you considered buying an item in this category in the last 90 days?','Randomly display A or B, not both.','Would you opt in to learn more about this concept? Yes / No.','Optional: What is the biggest concern about this offer?'],'status':'proposed, not run','guardrails':'Unpublished draft only until separately approved. Synthetic or simulated responses cannot establish human demand. Collect no contact information in this instrument.','decision_rule':'At planned sample size, advance if estimated lift reaches the minimum worthwhile lift and the lower 95% confidence bound exceeds zero; deprioritize if the upper bound is below the minimum; otherwise revise. No sequential significance claims.'}
    plan['experiment_id']=hashlib.sha256(json.dumps(plan,sort_keys=True).encode()).hexdigest()[:16]
    return plan

def analyze(plan, counts, provenance, source_note=''):
    if provenance not in ('simulation','synthetic','human_reported'): raise ValueError('Choose simulation, synthetic or human_reported provenance.')
    if provenance!='simulation' and not str(source_note).strip(): raise ValueError('Provide the source / survey identifier and collection details.')
    n=[]; k=[]
    for arm in ('A','B'):
        row=counts[arm]; nn=integer(row['n'],arm+' n'); kk=integer(row['yes'],arm+' yes')
        if not 1<=nn<=10000000 or not 0<=kk<=nn: raise ValueError('Invalid arm counts.')
        n.append(nn); k.append(kk)
    p,q=k[0]/n[0],k[1]/n[1]; d=q-p
    l0,u0=wilson(k[0],n[0]); l1,u1=wilson(k[1],n[1]); lo=d-math.sqrt((q-l1)**2+(u0-p)**2); hi=d+math.sqrt((u1-q)**2+(p-l0)**2)
    target=integer(plan['target_per_arm'],'target_per_arm'); delta=float(plan['minimum_lift'])
    if provenance!='human_reported': decision='Rehearsal only — no real-world demand conclusion.'
    elif min(n)<target: decision='Insufficient planned sample — continue collection or treat as exploratory.'
    elif d>=delta and lo>0: decision='Advance to a real behavioral pilot, subject to independent data and design review.'
    elif hi<delta: decision='Deprioritize this concept or redesign its value proposition.'
    else: decision='Inconclusive — revise or gather a new preregistered sample.'
    return {'experiment_id':plan['experiment_id'],'provenance':provenance,'source_note':str(source_note)[:1000],'counts':counts,'rates':{'A':p,'B':q},'absolute_lift':d,'ci95':[max(-1,lo),min(1,hi)],'minimum_lift':delta,'planned_sample_reached':min(n)>=target,'decision':decision,'next_research': 'Investigate why customers rejected or accepted the differentiated value proposition; compare cost of seller verification with incremental value. Do not optimize on a simulated outcome.' if provenance!='human_reported' or min(n)<target or d<delta or lo<=0 else 'Test revealed willingness to pay and seller-side operational burden with a preregistered field pilot.','limitations':'Newcombe-Wilson difference interval assumes independent binomial observations. Imported counts are self-reported and not authenticated; randomization, sample quality, and design integrity require external review. Survey opt-in is not a purchase.'}
