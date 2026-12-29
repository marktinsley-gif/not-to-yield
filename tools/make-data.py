import json,os,re
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src=open('/mnt/project-files/board-mockups/source/board2.py').read()
a=src.index("def node(N,k"); b=src.index("FC=[(")
R,Lf,U,D=(27,6,'start'),(-27,6,'end'),(0,-28,'middle'),(0,39,'middle')
SERIF='';sea='#3c6c76'
exec(src[a:b])
def out(N,E,P,h,name,goal):
    # drop the mock-up's sample tokens, keep places, sites and labels
    nodes={}
    for k,v in N.items():
        d=dict(x=v['x'],y=v['y'],n=v['n'])
        if v.get('l'): d['label']=v['l'].replace('|',' '); d['lp']=list(v['lp']); d['lines']=v['l'].split('|')
        if v.get('start'): d['start']=True
        if k==goal: d['goal']=True
        if 's' in v.get('f',''): d['site']=True
        if 'p' in v.get('f',''): d['photo']=True
        nodes[k]=d
    return dict(name=name,w=1440,h=h,nodes=nodes,edges=[[e[0],e[1]]+([list(e[2])] if len(e)>2 else []) for e in E],places=[list(p) for p in P])
M=dict(passage=out(w,wE,wP,580,'Northwest Passage','goal'),north=out(n,nE,nP,600,'North Pole','pole'),south=out(s,sE,sP,716,'South Pole','pole'))
M['north']['depots']=['kane','conger','col','mj']
M['passage']['blockable']=['bel','fra','mcc','mer','pws','vic']
for m in M.values():
    for e in m['edges']: assert m['nodes'][e[1]]['n']-m['nodes'][e[0]]['n']==1,e
js=lambda o:json.dumps(o,ensure_ascii=False,separators=(',',':'))
t='// Places, distances, routes and sites, taken from the map board mock-ups (board-mockups/source/board2.py).\nexport const MAPS = {\n'
for k,m in M.items():
    t+=f"{k}: {{name:{js(m['name'])}, w:{m['w']}, h:{m['h']}, depots:{js(m.get('depots'))}, blockable:{js(m.get('blockable',[]))},\n nodes:{{\n"+''.join(f"  {q}: {js(v)},\n" for q,v in m['nodes'].items())+" },\n edges:"+js(m['edges'])+",\n places:"+js(m['places'])+"},\n"
t+='};\n'
open(ROOT+'/js/maps.js','w').write(t)
slug=lambda s:re.sub(r'[^a-z]+','-',s.lower().replace('ø','o').replace('’','')).strip('-')
C=json.load(open('/mnt/project-files/cards/cards.json'))
seen={c['name'] for c in C}
C+=[c for c in json.load(open('/mnt/project-files/cards/new-cards.json')) if c['name'] not in seen]  # the second forty; pictures follow
ART={a['name']:a for a in json.load(open('/mnt/project-files/cards/finished/app/card-art.json'))}  # the pictures themselves are copied to img/cards/
assert set(ART)<={c['name'] for c in C}; print('no picture yet:',len(C)-len(ART))
LOOK={a['field']:(a['colour'],a['fieldIcon']) for a in ART.values() if a.get('field')}
rows=[]
for c in C:
    c=dict(c); c.pop('source');c.pop('check');c.pop('where'); c['id']=slug(c['name']); like,new=c.pop('like',''),c.pop('new','')
    if like and not new: c['fx']=slug(like)  # works exactly like this card
    c['deck']='tech' if c['deck']=='Technology' else 'sci'
    if c.get('map'): c['map']={'South Pole':'south','North Pole':'north','Northwest Passage':'passage'}[c['map']]
    if c.get('stop'):
        c['node']=next(k for k,v in M[c['map']]['nodes'].items() if v.get('label')==c['stop']); assert M[c['map']]['nodes'][c['node']].get('site')
    if c.get('effect'): c['effect']=c['effect'].replace('1 more fame or 2 more money','1 more fame and 2 more money')  # a lecture pays both
    if c['deck']=='tech': c.pop('fame')
    a=ART.get(c['name'])
    if a: c.update(history=a['history'],art=a['file'],focus=a['focus'],credit=a['credit'])
    if c['deck']=='sci':
        c['colour'],c['fieldIcon']=LOOK[c['group']]; m={'south':'south','north':'north','passage':'pass'}.get(c.get('map'),'any'); c['places']=['pin',m] if c.get('node') else [m]
        assert not a or c['places']==a['locationIcons'],c['name']
    rows.append({k:v for k,v in c.items() if v not in (None,'')})
    print(c['id'],end=' ')
open(ROOT+'/js/cards.js','w').write('// The drafted cards (cards/cards.json and new-cards.json) with their pictures (cards/finished/app/card-art.json).\nexport const CARDS = [\n'+''.join(' '+js(r)+',\n' for r in rows)+'];\n')
I=json.load(open('/mnt/project-files/cards/finished/app/card-art-2.json'))['icons']
open(ROOT+'/js/card-icons.js','w').write('// Field and location icons for the science cards (cards/finished/app/card-art-2.json).\nexport const CARD_ICONS = '+json.dumps(I,ensure_ascii=False,indent=1)+';\n')
