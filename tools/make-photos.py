# Copies the photograph pictures and their words (project-files/photos/app) into the app: img/photos/ and js/photos.js.
import json,os,shutil
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); SRC='/mnt/project-files/photos/app/'
P=json.load(open(SRC+'photos.json')); os.makedirs(ROOT+'/img/photos',exist_ok=True)
for k in P: shutil.copyfile(f'{SRC}{k}.jpg',f'{ROOT}/img/photos/{k}.jpg')
open(ROOT+'/js/photos.js','w').write('// Pictures for the photograph spots, by map and space. Made by tools/make-photos.py.\nexport const PHOTOS = '+json.dumps({k:{x:v[x] for x in ('title','history','credit','w','h')} for k,v in P.items()},ensure_ascii=False,indent=1)+';\n')
print(len(P))
