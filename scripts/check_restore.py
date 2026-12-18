"""Restore a real pg_dump into a second disposable CI database; never accept a DB URL."""
import hashlib,json,os,re,subprocess,sys
if os.environ.get('CI')!='true' or os.environ.get('GITHUB_ACTIONS')!='true':raise SystemExit('Disposable GitHub Actions CI only.')
container=sys.argv[1]
if not re.fullmatch(r'[a-f0-9]{12,64}',container):raise SystemExit('Expected the CI PostgreSQL service container ID.')
source='coworking_tests';target='coworking_restore_drill'
def pg(*args,data=None):
    p=subprocess.run(['docker','exec','-i',container,*args],input=data,stdout=subprocess.PIPE,stderr=subprocess.PIPE)
    if p.returncode:raise RuntimeError('PostgreSQL restore drill command failed (details suppressed).')
    return p.stdout
def sql(db,statement):return pg('psql','-U','postgres','-d',db,'-At','-v','ON_ERROR_STOP=1','-c',statement).decode()
def fingerprint(db):
    names=sql(db,"select tablename from pg_tables where schemaname='public' order by tablename").splitlines();result={}
    for name in names:
        if not re.fullmatch(r'[a-z_]+',name):raise RuntimeError('Unexpected synthetic table name.')
        rows=sql(db,f'SELECT row_to_json(t)::text FROM "{name}" t').splitlines()
        result[name]=(len(rows),hashlib.sha256('\n'.join(sorted(rows)).encode()).hexdigest())
    sequences=sql(db,"SELECT sequencename,last_value FROM pg_sequences WHERE schemaname='public' ORDER BY sequencename")
    return result,sequences
created=False
try:
    before=fingerprint(source)
    assert before[0]['users'][0]>=3 and before[0]['bookings'][0]>=1 and before[0]['booking_feedback'][0]>=1
    dump=pg('pg_dump','-U','postgres','-Fc','--no-owner','--no-acl',source);assert dump.startswith(b'PGDMP')
    pg('createdb','-U','postgres',target);created=True
    pg('pg_restore','-U','postgres','--dbname',target,'--no-owner','--no-acl','--exit-on-error',data=dump)
    assert fingerprint(target)==before,'Restored rows or sequence values differ.'
    sql(target,'BEGIN; INSERT INTO amenities(name,created_at,updated_at,pid) VALUES (\'CI restored sequence check\',now(),now(),\'00000000-0000-4000-8000-000000000001\'); ROLLBACK;')
    print(json.dumps({'restore_drill_passed':True,'tables_matched':len(before[0]),'rows_and_sequences_matched':True,'nonempty_booking_feedback_fixture':True,'production_database_used':False}))
finally:
    if created:pg('dropdb','-U','postgres',target)
