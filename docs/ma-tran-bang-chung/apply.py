import json,re,sys
sha,run=sys.argv[1],sys.argv[2]   # SHA cuối, run id CI xanh
d={}
for f in ['tc01-36','tc37-72','rc','lc-fsc']:
    d.update({k:v for k,v in json.load(open(f'/home/user/HAK_APP_FSC/docs/ma-tran-bang-chung/{f}.json')).items() if not k.startswith('_')})
p='/home/user/HAK_APP_FSC/HAK_ACCEPTANCE_MATRIX.md'
L=open(p,encoding='utf-8').read().split('\n')
cnt={}
for i,l in enumerate(L):
    m=re.match(r'\| ([A-Z]+-\d+) \|',l)
    if not m or m.group(1) not in d: continue
    r=d[m.group(1)]; c=l.split(' | ')
    st=r['status']
    # Quy tắc thận trọng: PASS chỉ khi không còn khoảng trống đã biết; Google giả lập hoặc phần chưa kiểm không được tính PASS.
    if st=='COVERED_LINUX' and (re.search(r'\b(chưa|không có|thiếu)\b', r.get('gap') or '', re.I) or 'giả lập' in (r.get('actual') or '')+(r.get('gap') or '')):
        st='PARTIAL'
    new={'COVERED_LINUX':'PASS','PARTIAL':'PARTIAL','WINDOWS_ONLY':'PARTIAL','NO_TEST':'NO_EVIDENCE','PRODUCTION_OFF':'BLOCKED'}[st]
    cnt[new]=cnt.get(new,0)+1
    clean=lambda s:str(s).replace('|','/').replace('\n',' ')
    c[2]=new; c[3]=sha[:12]
    c[4]=clean('; '.join(r['tests'][:4]) if r['tests'] else 'Chưa có test khẳng định tiêu chí')
    c[7]=clean(r['actual'] or 'Chưa có assertion trực tiếp')
    c[8]=f'Run {run} (xanh) + chạy cục bộ Linux 06/12/2026' if new=='PASS' else (f'Run {run} (nền Windows/Linux)' if new!='NO_EVIDENCE' else '—')
    c[9]='Artifact HAKQN-Setup-'+sha+' (cùng run)' if new=='PASS' else c[9]
    lim=[]
    if r.get('gap'): lim.append(r['gap'])
    if st=='PRODUCTION_OFF': lim.append('Production HAKR1/HAKRA1 TẮT; chỉ phạm vi QA đạt.')
    if st=='WINDOWS_ONLY' or r.get('windows_part'): lim.append('Phần Windows: '+str(r.get('windows_part') or 'cần chạy trên Windows'))
    c[10]=clean(' '.join(lim)) if lim else '–'
    c[11]='–' if new=='PASS' else clean(c[11] if 'c65c110' not in c[11] else 'Bổ sung bằng chứng nêu ở cột Giới hạn; KCS độc lập kiểm lại.')
    L[i]=' | '.join(c)
open(p,'w',encoding='utf-8').write('\n'.join(L))
print(cnt, len(d))
