<?php
// Invoked only by check_concurrency.py against its isolated temporary database.
require __DIR__.'/../vendor/autoload.php';
$app = require __DIR__.'/../bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
$go = (float) $argv[2]; while (microtime(true) < $go) usleep(1000);
$date = \Carbon\CarbonImmutable::now('Africa/Addis_Ababa')->addDay()->format('Y-m-d');
$desk = \App\Models\Desk::first();
try {
    if ($argv[1] === 'maintenance') {
        $request = \Illuminate\Http\Request::create('/api/maintenance', 'POST', ['type' => 'desk', 'resource_pid' => $desk->pid,
            'starts_at' => $date.'T14:00', 'ends_at' => $date.'T15:00', 'reason' => 'Synthetic race inspection']);
        $request->setUserResolver(fn () => \App\Models\User::where('email', 'manager@example.test')->firstOrFail());
        app(\App\Http\Controllers\MaintenanceController::class)->store($request, app(\App\Services\AvailabilityService::class));
    } else {
        app(\App\Services\BookingService::class)->create(\App\Models\User::where('email', 'member@example.test')->firstOrFail(),
            ['type' => 'desk', 'resource_pid' => $desk->pid, 'start_datetime' => $date.'T14:00', 'end_datetime' => $date.'T15:00', 'notes' => null, 'request_key' => (string) \Illuminate\Support\Str::uuid()]);
    }
    echo json_encode(['status' => 201]);
} catch (\Symfony\Component\HttpKernel\Exception\HttpException $error) {
    echo json_encode(['status' => $error->getStatusCode()]);
}
