<?php
require __DIR__.'/../vendor/autoload.php';$app=require __DIR__.'/../bootstrap/app.php';$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
if(getenv('CI')!=='true' || getenv('GITHUB_ACTIONS')!=='true' || !app()->environment('testing') || config('database.default')!=='pgsql' || config('database.connections.pgsql.database')!=='coworking_tests' || config('database.connections.pgsql.host')!=='127.0.0.1')throw new RuntimeException('Only the disposable CI database may be seeded.');
Illuminate\Support\Facades\Http::preventStrayRequests();
Illuminate\Support\Facades\Artisan::call('db:seed',['--class'=>'Database\Seeders\DemoSeeder','--force'=>true]);
$user=App\Models\User::where('email','member@example.test')->firstOrFail();$desk=App\Models\Desk::firstOrFail();
$booking=App\Models\Booking::create(['user_id'=>$user->id,'bookable_type'=>App\Models\Desk::class,'bookable_id'=>$desk->id,'start_datetime'=>now()->subDays(2),'end_datetime'=>now()->subDays(2)->addHour(),'total_amount'=>'120.00','status'=>'confirmed','booking_reference'=>'CI-RECOVERY-ONLY','notes'=>'Synthetic restore fixture','request_key'=>(string)Illuminate\Support\Str::uuid(),'payload_hash'=>hash('sha256','ci-restore'),'rate_basis'=>'hourly']);
App\Models\BookingFeedback::create(['booking_id'=>$booking->id,'rating'=>4,'comment'=>'Synthetic workspace recovery feedback.','ai_consent'=>false]);
echo "Synthetic recovery rows prepared; no mail, payments or provider calls.\n";
