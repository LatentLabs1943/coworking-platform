<?php
require __DIR__.'/../vendor/autoload.php';
$app=require __DIR__.'/../bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
use App\Models\{User,Desk};
use App\Services\BookingService;
use Illuminate\Support\Str;
if(($argv[1]??'')==='setup') {
    User::firstOrCreate(['email'=>'race@example.test'],['name'=>'Race tester','password'=>Str::random(32)]);
    echo "ready\n";exit;
}
$go=(float)$argv[2];
while(microtime(true)<$go) usleep(1000);
$day=\Carbon\CarbonImmutable::now('Africa/Addis_Ababa')->addDay()->format('Y-m-d');
try {
    $b=app(BookingService::class)->create(User::where('email',$argv[1])->firstOrFail(),[
        'type'=>'desk','resource_pid'=>Desk::first()->pid,'start_datetime'=>$day.'T10:00',
        'end_datetime'=>$day.'T11:00','notes'=>null,'request_key'=>(string)Str::uuid(),
    ]);
    echo json_encode(['status'=>201,'pid'=>$b->pid]);
} catch(\Symfony\Component\HttpKernel\Exception\HttpException $e) {
    echo json_encode(['status'=>$e->getStatusCode()]);
}
