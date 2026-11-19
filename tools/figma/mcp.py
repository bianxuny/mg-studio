import json, sys, urllib.request
URL='http://127.0.0.1:3845/mcp'
H={'Content-Type':'application/json','Accept':'application/json, text/event-stream'}
def post(body, sid=None):
    h=dict(H)
    if sid: h['mcp-session-id']=sid
    r=urllib.request.urlopen(urllib.request.Request(URL,json.dumps(body).encode(),h),timeout=600)
    sid2=r.headers.get('mcp-session-id') or sid
    raw=r.read().decode()
    out=None
    for line in raw.splitlines():
        if line.startswith('data:'):
            out=json.loads(line[5:])
    if out is None and raw.strip().startswith('{'): out=json.loads(raw)
    return out, sid2
def session():
    _,sid=post({"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-03-26","capabilities":{},"clientInfo":{"name":"cc","version":"0"}}})
    post({"jsonrpc":"2.0","method":"notifications/initialized"},sid)
    return sid
def call(sid,name,args,i=2):
    o,_=post({"jsonrpc":"2.0","id":i,"method":"tools/call","params":{"name":name,"arguments":args}},sid)
    return o
if __name__=='__main__':
    sid=session()
    name=sys.argv[1]; args=json.loads(sys.argv[2]); out=sys.argv[3]
    o=call(sid,name,args)
    json.dump(o,open(out,'w'),ensure_ascii=False)
    res=o.get('result',{}); cs=res.get('content',[])
    print('isError',res.get('isError'),'parts',[(c['type'],len(c.get('text',''))) for c in cs])
    if cs and cs[0]['type']=='text': print(cs[0]['text'][:400])
