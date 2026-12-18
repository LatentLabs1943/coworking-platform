"""Race independent PHP processes against an isolated SQLite database."""
import base64,json,os,pathlib,secrets,subprocess,tempfile,time
root=pathlib.Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory(prefix='coworking-race-') as directory:
    db=pathlib.Path(directory)/'race.sqlite'; db.touch()
    env={**os.environ,'APP_ENV':'testing','APP_DEBUG':'false','DB_CONNECTION':'sqlite','DB_DATABASE':str(db),
         'APP_KEY':'base64:'+base64.b64encode(secrets.token_bytes(32)).decode(),'CACHE_STORE':'array','SESSION_DRIVER':'array','MAIL_MAILER':'array'}
    def command(*args): return subprocess.check_output(['php',*args],cwd=root,env=env,text=True,stderr=subprocess.STDOUT)
    command('artisan','migrate','--force','--no-interaction')
    command('artisan','db:seed','--class=DemoSeeder','--force','--no-interaction')
    command('scripts/race.php','setup')
    go=str(time.time()+2)
    children=[subprocess.Popen(['php','scripts/race.php',email,go],cwd=root,env=env,text=True,stdout=subprocess.PIPE,stderr=subprocess.PIPE)
              for email in ['member@example.test','race@example.test']]
    results=[]
    for child in children:
        out,err=child.communicate(timeout=30)
        if child.returncode: raise RuntimeError(err or out)
        results.append(json.loads(out)['status'])
    assert sorted(results)==[201,409],results
    print('PASS: two independent writers produced one reservation and one conflict.')

    go=str(time.time()+2)
    children=[subprocess.Popen(['php','scripts/race-maintenance.php',action,go],cwd=root,env=env,text=True,stdout=subprocess.PIPE,stderr=subprocess.PIPE)
              for action in ['booking','maintenance']]
    results=[]
    for child in children:
        out,err=child.communicate(timeout=30)
        if child.returncode: raise RuntimeError(err or out)
        results.append(json.loads(out)['status'])
    assert sorted(results)==[201,409],results
    print('PASS: simultaneous maintenance and reservation produced one winner and one conflict.')

    command('scripts/race-payment.php', 'setup')
    go = str(time.time()+2)
    children = [subprocess.Popen(['php', 'scripts/race-payment.php', email, go], cwd=root, env=env,
                text=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE) for email in ['member@example.test', 'race@example.test']]
    results = []
    for child in children:
        out, err = child.communicate(timeout=30)
        if child.returncode: raise RuntimeError(err or out)
        results.append(json.loads(out)['status'])
    assert sorted(results) == [200, 409], results
    assert command('scripts/race-payment.php', 'count').strip() == '1'
    print('PASS: concurrent receipt reuse across two owners/resources paid exactly one order.')

    go=str(time.time()+2)
    children=[subprocess.Popen(['php','scripts/race-ai-budget.php',email,go],cwd=root,env=env,text=True,stdout=subprocess.PIPE,stderr=subprocess.PIPE)
              for email in ['member@example.test','race@example.test']]
    results=[]
    for child in children:
        out,err=child.communicate(timeout=30)
        if child.returncode: raise RuntimeError(err or out)
        results.append(json.loads(out)['status'])
    assert sorted(results)==[200,429],results
    assert command('scripts/race-ai-budget.php','count').strip()=='1'
    print('PASS: independent AI budget writers reserved exactly one shared allowance; no provider called.')
