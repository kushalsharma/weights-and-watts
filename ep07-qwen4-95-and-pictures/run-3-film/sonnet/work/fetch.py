import subprocess,shutil,re,sys,os
from PIL import Image,ImageDraw
PB=['node','<patchbay>/scripts/pb.ts']
names=sys.argv[2:]; rows=[]
for k in names:
    out=subprocess.run(PB+['wait','ep7-sonnet-infected-film','p-'+k,'1'],capture_output=True,text=True).stdout
    paths=re.findall(r'(/[^\n]*?\.png)',out)
    for i,p in enumerate(paths): shutil.copy(p,f'pics/{k}_{i+1}.png')
    rows.append((k,len(paths)))
W,H=448,256
mx=max(n for _,n in rows)
sheet=Image.new('RGB',(W*mx,H*len(rows)),'black'); d=ImageDraw.Draw(sheet)
for r,(k,n) in enumerate(rows):
    for i in range(n):
        sheet.paste(Image.open(f'pics/{k}_{i+1}.png').convert('RGB').resize((W,H)),(i*W,r*H))
        d.rectangle([i*W,r*H,i*W+110,r*H+16],fill='black'); d.text((i*W+3,r*H+2),f'{k}_{i+1}',fill='yellow')
sheet.save(sys.argv[1])
