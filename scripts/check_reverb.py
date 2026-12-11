"""Real two-client transport checks. CI uses synthetic keys; live mode uses owner login.

No bookings, accounts or emails are created. Credentials are read from environment
only and never printed. Requires the pinned websockets package used by CI.
"""
import contextlib
import hashlib
import hmac
import http.cookiejar
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from websockets.sync.client import connect

base = sys.argv[1].rstrip('/')
ci = '--ci' in sys.argv
stage = 'bootstrap'
client = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
csrf = ''
signed_in = False

def request(path, data=None):
    headers = {'Accept': 'application/json', 'Origin': base, 'Referer': base+'/', 'User-Agent': 'CoworkingReverbVerification/1.0', 'X-CSRF-TOKEN': csrf}
    if data is not None: headers['Content-Type'] = 'application/json'
    req = urllib.request.Request(base+path, data=json.dumps(data).encode() if data is not None else None, headers=headers)
    with client.open(req, timeout=40) as response:
        body = response.read()
        return json.loads(body) if body else None

def receive(socket):
    while True:
        packet = json.loads(socket.recv(timeout=15))
        if packet['event'] == 'pusher:ping':
            socket.send(json.dumps({'event': 'pusher:pong', 'data': {}}))
        else: return packet

def authorize(socket_id, channel):
    if ci:
        signature = hmac.new(os.environ['REVERB_TEST_SECRET'].encode(), (socket_id+':'+channel).encode(), hashlib.sha256).hexdigest()
        return settings['key']+':'+signature
    return request('/api/realtime/auth', {'socket_id': socket_id, 'channel_name': channel})['auth']

def publish():
    if not ci:
        request('/api/admin/realtime/probe', {'space_pid': space_pid})
        return
    # CI's signing secret never leaves the isolated deployment test workflow.
    path = '/apps/'+os.environ['REVERB_TEST_APP_ID']+'/events'
    payload = json.dumps({'name': 'availability.changed', 'channels': [channel], 'data': json.dumps({'resource_pid': None, 'type': None})}).encode()
    params = {'auth_key': settings['key'], 'auth_timestamp': str(int(time.time())), 'auth_version': '1.0', 'body_md5': hashlib.md5(payload).hexdigest()}
    query = urllib.parse.urlencode(sorted(params.items()))
    signature = hmac.new(os.environ['REVERB_TEST_SECRET'].encode(), ('POST\n'+path+'\n'+query).encode(), hashlib.sha256).hexdigest()
    req = urllib.request.Request('http://127.0.0.1:8080'+path+'?'+query+'&auth_signature='+signature, data=payload, headers={'Content-Type': 'application/json'})
    with urllib.request.urlopen(req, timeout=10) as response: assert response.status == 200

try:
    boot = request('/bootstrap'); csrf = boot['csrf_token']
    if not ci:
        stage = 'owner-session'
        request('/login', {'email': os.environ['COWORKING_TEST_ADMIN_EMAIL'], 'password': os.environ['COWORKING_TEST_ADMIN_PASSWORD']})
        signed_in = True; boot = request('/bootstrap'); csrf = boot['csrf_token']
        assert boot['user']['role'] == 'admin'
        space_pid = request('/api/spaces')['data'][0]['pid']
    settings = boot['realtime']; assert settings and 'secret' not in settings
    channel = 'private-availability.'+('synthetic-ci-space' if ci else space_pid)
    address = ('wss' if settings['scheme'] == 'https' else 'ws')+'://'+settings['host']+':'+str(settings['port'])+'/app/'+settings['key']+'?protocol=7&client=js&version=8.4.0&flash=false'
    stage = 'origin-guard'
    with connect(address, origin='https://untrusted.example.test', open_timeout=20, proxy=None) as bad:
        assert receive(bad)['event'] == 'pusher:error'
    stage = 'two-private-connections'
    with contextlib.ExitStack() as stack:
        sockets = [stack.enter_context(connect(address, origin=base, open_timeout=25, proxy=None)) for _ in range(2)]
        identifiers = []
        for socket in sockets:
            packet = receive(socket); assert packet['event'] == 'pusher:connection_established'
            socket_id = json.loads(packet['data'])['socket_id']; identifiers.append(socket_id)
            socket.send(json.dumps({'event': 'pusher:subscribe', 'data': {'channel': channel, 'auth': authorize(socket_id, channel)}}))
            assert receive(socket)['event'] == 'pusher_internal:subscription_succeeded'
        assert identifiers[0] != identifiers[1]
        stage = 'server-publish-and-delivery'
        publish()
        for socket in sockets:
            packet = receive(socket); assert packet['event'] == 'availability.changed' and packet['channel'] == channel
            data = json.loads(packet['data']) if isinstance(packet['data'], str) else packet['data']
            assert data == {'resource_pid': None, 'type': None}
    print(json.dumps({'real_websocket_clients': 2, 'private_subscriptions_verified': True, 'origin_guard_verified': True, 'both_received_server_event': True, 'records_created': 0, 'emails_sent': 0}))
except Exception as error:
    print(json.dumps({'verified': False, 'stage': stage, 'error_type': type(error).__name__, 'http_status': getattr(error, 'code', None)}))
    sys.exit(1)
finally:
    if signed_in:
        try: request('/logout', {})
        except Exception: pass
