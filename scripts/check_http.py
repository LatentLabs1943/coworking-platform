"""Synthetic HTTP session checks for an empty CI deployment; no real email is sent."""
import http.cookiejar,json,re,secrets,sys,time,urllib.error,urllib.parse,urllib.request
base=sys.argv[1].rstrip('/')
jar=http.cookiejar.CookieJar(); client=urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
origin=urllib.parse.urlsplit(base).netloc
csrf=''
document_policy='no-referrer'
def request(path,method='GET',data=None,foreign=False):
    global document_policy
    headers={'Accept':'application/json','Content-Type':'application/json',
             'X-CSRF-TOKEN':csrf,'User-Agent':'CoworkingCIVerification/1.0'}
    if method not in ['GET','HEAD']:
        headers['Origin']=base
    # Same-origin browser GETs omit Origin. Follow the document policy instead
    # of always injecting the Referer that Sanctum needs to open the session.
    if document_policy=='strict-origin':
        headers['Referer']=base+'/'
    elif document_policy!='no-referrer':
        raise AssertionError('Unexpected document referrer policy')
    if foreign:headers['Referer']='https://untrusted.example/'
    req=urllib.request.Request(base+path,method=method,data=json.dumps(data).encode() if data is not None else None,
        headers=headers)
    try:
        with client.open(req,timeout=10) as response:
            if path=='/':document_policy=response.headers.get('Referrer-Policy','')
            return response.status,response.read().decode()
    except urllib.error.HTTPError as error:return error.code,error.read().decode()
for _ in range(40):
    try:
        status,_=request('/up')
        if status==200:break
    except (urllib.error.URLError,TimeoutError):pass
    time.sleep(1)
else:raise RuntimeError('Application did not become ready')
status,html=request('/');assert status==200
asset=re.search(r'src="(/spa/assets/[^"]+\.js)"',html).group(1)
assert request(asset)[0]==200
status,body=request('/bootstrap');assert status==200
csrf=json.loads(body)['csrf_token'];assert json.loads(body)['user'] is None
assert request('/api/user')[0]==401
assert request('/api/spaces')[0]==200
assert request('/_responsive')[0]==404
# The first mutation without a CSRF header must fail even when a browser cookie exists.
old=csrf;csrf='';assert request('/register','POST',{})[0]==419;csrf=old
email='ci-'+secrets.token_hex(6)+'@example.test';password=secrets.token_urlsafe(24)
status,body=request('/register','POST',{'name':'CI member','email':email,'password':password,'password_confirmation':password,'role':'admin'})
assert status==201,(status,body)
assert json.loads(body)['user']['role']=='member'
status,body=request('/bootstrap');csrf=json.loads(body)['csrf_token'];assert json.loads(body)['user']['role']=='member'
assert request('/api/user')[0]==200
for path in ['/api/bookings','/api/feedback','/api/ai','/api/billing']:
    assert request(path)[0]==200,('Authenticated browser GET failed',path)
assert request('/api/user',foreign=True)[0]==401
assert request('/api/admin/users')[0]==403
# Socket authorization is session- and CSRF-protected even when sockets are disabled.
socket_request={'socket_id':'1.2','channel_name':'private-reservations.synthetic'}
old=csrf;csrf='';assert request('/api/realtime/auth','POST',socket_request)[0]==419;csrf=old
assert request('/api/realtime/auth','POST',socket_request)[0] == (403 if json.loads(request('/bootstrap')[1]).get('realtime') else 503)
assert request('/api/spaces','POST',{})[0]==403
assert request('/logout','POST',{})[0]==204
assert request('/api/user')[0]==401
print('PASS: Apache routing, assets, CSRF, registration, member permissions, session and logout.')
