<?php
require __DIR__.'/../vendor/autoload.php';
$app=require __DIR__.'/../bootstrap/app.php';$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
if (!app()->environment('testing') || config('database.default')!=='sqlite' || !str_contains(config('database.connections.sqlite.database'),'coworking-race-')) throw new RuntimeException('Disposable test database required.');
config(['ai.daily_limit'=>1]);
if ($argv[1]==='count') { echo \Illuminate\Support\Facades\DB::table('ai_usage_windows')->where('key','like','day:%')->sum('used');exit; }
$user=\App\Models\User::where('email',$argv[1])->firstOrFail();
while(microtime(true)<(float)$argv[2]) usleep(1000);
try { \App\Services\AiBudget::reserve($user);echo json_encode(['status'=>200]); }
catch(\Symfony\Component\HttpKernel\Exception\HttpException $e) {echo json_encode(['status'=>$e->getStatusCode()]);}
