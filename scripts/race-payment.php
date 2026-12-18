<?php
// Synthetic fixtures only, invoked by check_concurrency.py's disposable database.
require __DIR__.'/../vendor/autoload.php';
$app = require __DIR__.'/../bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
use App\Models\{Booking, Desk, PaymentOrder, User};
use App\Services\{BookingService, TelebirrReceipt};
use App\Http\Controllers\PaymentController;
use Illuminate\Support\Facades\Http;
use Illuminate\Http\Request;
if (!app()->environment('testing') || config('database.default') !== 'sqlite'
    || !str_contains(config('database.connections.sqlite.database'), 'coworking-race-')) throw new RuntimeException('Disposable test database required.');
config(['payments.telebirr_enabled' => true, 'payments.links_api_key' => 'synthetic-key', 'payments.receiver_number' => '0911000000', 'payments.receiver_name' => 'Synthetic Receiver']);
$members = ['member@example.test', 'race@example.test'];
if ($argv[1] === 'setup') {
    $date = \Carbon\CarbonImmutable::now('Africa/Addis_Ababa')->addDay()->format('Y-m-d');
    foreach ($members as $i => $email) {
        $desk = Desk::orderBy('id')->skip($i)->firstOrFail(); $desk->update(['hourly_rate' => '120.00']);
        $member = User::where('email', $email)->firstOrFail();
        $booking = app(BookingService::class)->create($member, ['type' => 'desk', 'resource_pid' => $desk->pid,
            'start_datetime' => $date.'T11:00', 'end_datetime' => $date.'T12:00', 'request_key' => (string) \Illuminate\Support\Str::uuid()]);
        $request = Request::create('/', 'POST'); $request->setUserResolver(fn () => $member);
        app(PaymentController::class)->open($request, $booking->pid);
    }
    echo 'ready'; exit;
}
if ($argv[1] === 'count') { echo PaymentOrder::where('status', 'paid')->count(); exit; }
$member = User::where('email', $argv[1])->firstOrFail();
$order = PaymentOrder::where('user_id', $member->id)->firstOrFail();
Http::preventStrayRequests();
Http::fake(function () use ($argv) {
    while (microtime(true) < (float) $argv[2]) usleep(1000);
    return Http::response(['ok' => true, 'providerKey' => 'telebirr',
        'receipt' => ['source' => 'telebirr-html', 'transactionStatus' => 'Completed', 'receiptNo' => 'RACE1234AB',
            'creditedPartyName' => 'Synthetic Receiver', 'creditedPartyAccountNo' => '251911****00', 'settledAmount' => '120 Birr',
            'paymentDate' => now('Africa/Addis_Ababa')->format('d-m-Y H:i:s')],
        'receiverCheck' => ['match' => true, 'account' => 'match', 'name' => 'match'],
        'amountCheck' => ['match' => true, 'result' => 'exact', 'paid' => 120, 'expected' => 120]]);
});
$request = Request::create('/', 'POST', ['reference' => 'RACE1234AB', 'consent' => true]);
$request->setUserResolver(fn () => $member);
try {
    $result = app(PaymentController::class)->verify($request, $order->pid, app(TelebirrReceipt::class));
    echo json_encode(['status' => $result->getStatusCode()]);
} catch (\Symfony\Component\HttpKernel\Exception\HttpException $error) { echo json_encode(['status' => $error->getStatusCode()]); }
