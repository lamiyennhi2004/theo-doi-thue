import base64,re
P='/home/claude/thue/src/'
h=open(P+'page.html',encoding='utf-8').read()
jsz=open('/opt/node-tools/node_modules/jszip/dist/jszip.min.js',encoding='utf-8').read()
logo=open('/home/claude/logo3/vala.svg',encoding='utf-8').read()
logoh=open('/home/claude/logo3/vala.svg',encoding='utf-8').read().replace('a_','ah_')
fav='data:image/svg+xml;base64,'+base64.b64encode(open('/home/claude/logo3/vala.svg','rb').read()).decode()
for k,v in [('__FAVICON__',fav),('__LOGO__',logo.replace('`','\\`')),('__LOGOH__',logoh.replace('`','\\`')),('__LIB__',open(P+'lib.js',encoding='utf-8').read()),('__APP__',open(P+'app.js',encoding='utf-8').read()),('__JSZIP__',jsz)]:
    i=h.index(k); h=h[:i]+v+h[i+len(k):]
open('/home/claude/thue/Theo doi thue nhieu cong ty.html','w',encoding='utf-8').write(h)
print(len(h))
