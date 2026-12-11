import re,sys,subprocess,tempfile
for f in sys.argv[1:]:
    html=open(f,encoding='utf-8').read()
    for i,m in enumerate(re.findall(r'<script(?![^>]*src)[^>]*>(.*?)</script[^>]*>',html,re.S|re.I)):
        t=tempfile.NamedTemporaryFile('w',suffix='.js',delete=False,encoding='utf-8');t.write(m);t.close()
        r=subprocess.run(['node','--check',t.name],capture_output=True,text=True)
        print(f,i,'OK' if r.returncode==0 else r.stderr)
