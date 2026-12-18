"""Anonymous read-only operational probe. No login, model call, payment or email."""
import http.cookiejar,json,sys,urllib.request,urllib.error,urllib.parse
base=(sys.argv[1] if len(sys.argv)>1 else 'https://latentlabs-coworking.onrender.com').rstrip('/')
url=urllib.parse.urlsplit(base)
if url.scheme!='https' and url.hostname not in ['127.0.0.1','localhost']:raise SystemExit('HTTPS required outside loopback.')
jar=http.cookiejar.CookieJar();client=urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
def get(path):
    try:
        with client.open(urllib.request.Request(base+path,headers={'Accept':'application/json','User-Agent':'CoworkingPublicOperationsProbe/1.0'}),timeout=40) as r:return r.status,r.headers,r.read()
    except urllib.error.HTTPError as e:return e.code,e.headers,e.read()
status,headers,body=get('/ready');assert status==200 and json.loads(body)=={'status':'ready'}
assert headers.get('Referrer-Policy')=='strict-origin' and headers.get('X-Content-Type-Options')=='nosniff'
status,headers,body=get('/bootstrap');assert status==200 and json.loads(body)['user'] is None and 'no-store' in headers.get('Cache-Control','')
sessions=[c for c in jar if 'session' in c.name];assert len(sessions)==1
if url.scheme=='https':assert sessions[0].secure
assert any(k.lower()=='httponly' for k in sessions[0]._rest)
for path in ['/api/bookings','/api/feedback','/api/admin/users','/api/admin/booking-mail','/api/billing/insights','/api/maintenance']:
    assert get(path)[0]==401,path
for path in ['/.env','/.git/config','/.coworking-hosting.xml','/.coworking-ai.xml','/apps/synthetic/events','/_responsive']:
    assert get(path)[0] in [403,404],path
assert get('/api/spaces')[0]==200
status,headers,_=get('/password-reset/synthetic-reset-log-marker?email=synthetic-log-marker@example.test')
assert status==200 and headers.get('Referrer-Policy')=='strict-origin'
print(json.dumps({'public_operations_passed':True,'database_ready':True,'private_routes_denied':6,'private_file_and_publish_paths_denied':6,'secure_httponly_session':url.scheme=='https','sensitive_responses_no_store':True,'mutations_or_provider_calls':0}))
