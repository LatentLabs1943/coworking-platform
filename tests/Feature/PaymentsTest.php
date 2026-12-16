<?php
use App\Models\{Booking, Desk, PaymentOrder, User};
use Illuminate\Support\Facades\{Http, RateLimiter};
use Illuminate\Support\Str;

beforeEach(function () {
    $this->travelTo(\Carbon\Carbon::parse('2026-12-16 07:00:00', 'UTC'));
    $this->seed(\Database\Seeders\DemoSeeder::class);
    $this->member = User::where('email', 'member@example.test')->firstOrFail();
    $this->desk = Desk::where('name', 'Window desk')->firstOrFail();
    config(['payments.telebirr_enabled' => true, 'payments.links_api_key' => 'synthetic-key', 'payments.receiver_number' => '0911000000', 'payments.receiver_name' => 'Synthetic Receiver']);
    Http::preventStrayRequests();
    $this->actingAs($this->member);
    $this->booking = $this->postJson('/api/bookings', ['type' => 'desk', 'resource_pid' => $this->desk->pid, 'start_datetime' => '2026-12-17T09:00', 'end_datetime' => '2026-12-17T10:00', 'request_key' => (string) Str::uuid()])->assertCreated()->json('pid');
    $this->open = fn () => $this->postJson('/api/bookings/'.$this->booking.'/payment', ['amount' => '0.01', 'receiver_number' => 'untrusted']);
    $this->receipt = [
        'ok' => true, 'providerKey' => 'telebirr',
        'receipt' => ['source' => 'telebirr-html', 'transactionStatus' => 'Completed', 'receiptNo' => 'FAKE1234AB',
            'creditedPartyName' => 'Synthetic Receiver', 'creditedPartyAccountNo' => '251911****00', 'settledAmount' => '120 Birr',
            'payerName' => 'Private Fixture Payer', 'paymentDate' => '16-12-2026 10:00:00'],
        'receiverCheck' => ['match' => true, 'account' => 'match', 'name' => 'match'],
        'amountCheck' => ['match' => true, 'result' => 'exact', 'paid' => 120, 'expected' => 120],
    ];
});

test('payment orders preserve server price receiver and identity on replay', function () {
    $pid = ($this->open)()->assertOk()->assertJsonPath('amount', '120.00')->assertJsonPath('receiver_number', '0911000000')->json('pid');
    config(['payments.receiver_number' => '0911999999']);
    ($this->open)()->assertJsonPath('pid', $pid)->assertJsonPath('receiver_number', '0911000000');
    expect(PaymentOrder::count())->toBe(1);
    Http::assertNothingSent();
});

test('only the reservation owner can read create or verify its payment', function () {
    $pid = ($this->open)()->json('pid');
    $this->actingAs(User::where('email', 'admin@example.test')->firstOrFail());
    $this->getJson('/api/bookings/'.$this->booking.'/payment')->assertForbidden();
    ($this->open)()->assertForbidden();
    $this->postJson('/api/payments/'.$pid.'/telebirr', ['reference' => 'FAKE1234AB', 'consent' => true])->assertForbidden();
    Http::assertNothingSent();
});

test('disabled configuration never exposes receiving details or sends a request', function () {
    config(['payments.telebirr_enabled' => false]);
    $this->getJson('/api/bookings/'.$this->booking.'/payment')->assertJsonPath('local_enabled', false)->assertJsonPath('order', null)->assertJsonPath('global_enabled', false);
    ($this->open)()->assertStatus(503);
    expect(PaymentOrder::count())->toBe(0); Http::assertNothingSent();
});

test('exact current receipt marks paid and the identical retry skips the network', function () {
    Http::fake(['https://links.et/api/verify' => Http::response($this->receipt)]);
    $pid = ($this->open)()->json('pid');
    $this->postJson('/api/payments/'.$pid.'/telebirr', ['reference' => 'fake1234ab', 'consent' => true])->assertOk()->assertJsonPath('status', 'paid');
    $this->postJson('/api/payments/'.$pid.'/telebirr', ['reference' => 'FAKE1234AB', 'consent' => true])->assertOk()->assertJsonPath('status', 'paid');
    Http::assertSentCount(1);
    Http::assertSent(fn ($r) => $r->url() === 'https://links.et/api/verify' && $r['reference'] === 'FAKE1234AB' && $r['expect']['amount'] === 120 && $r['expect']['receiverAccount'] === '0911000000' && $r->hasHeader('Idempotency-Key'));
    expect(PaymentOrder::first()->paid_at)->not->toBeNull();
    expect(Booking::where('pid', $this->booking)->first()->status->value)->toBe('confirmed');
});

test('receipt validation fails closed for mismatches and ambiguous data', function ($path, $value) {
    $body = $this->receipt; data_set($body, $path, $value);
    Http::fake(['https://links.et/api/verify' => Http::response($body)]);
    $pid = ($this->open)()->json('pid');
    $response = $this->postJson('/api/payments/'.$pid.'/telebirr', ['reference' => 'FAKE1234AB', 'consent' => true])->assertUnprocessable();
    expect($response->getContent())->not->toContain('Private Fixture Payer');
    expect(PaymentOrder::first()->status)->toBe('unpaid');
})->with([
    ['ok', false], ['providerKey', 'cbe'], ['receipt.source', 'cbe-pdf'], ['receipt.transactionStatus', 'Pending'],
    ['receipt.receiptNo', 'OTHER123AB'], ['receiverCheck.match', null], ['receiverCheck.account', 'not_shown'],
    ['receiverCheck.name', 'mismatch'], ['receipt.creditedPartyName', 'Synthetic'], ['receipt.creditedPartyAccountNo', '251*******'],
    ['amountCheck.paid', 119], ['amountCheck.expected', 121], ['amountCheck.match', false], ['amountCheck.result', 'over'],
    ['receipt.settledAmount', '120 USD'], ['receipt.settledAmount', '121 Birr'],
    ['receipt.paymentDate', '15-12-2026 10:00:00'], ['receipt.paymentDate', '16-12-2026 10:04:00'],
    ['receipt.paymentDate', '32-12-2026 10:00:00'], ['receipt.paymentDate', null], ['receipt', 'malformed'],
]);

test('pending upstream response and unavailable provider never mark paid', function ($status, $body) {
    Http::fake(['https://links.et/api/verify' => Http::response($body, $status)]);
    $pid = ($this->open)()->json('pid');
    $this->postJson('/api/payments/'.$pid.'/telebirr', ['reference' => 'FAKE1234AB', 'consent' => true])->assertStatus($status === 202 ? 202 : 503);
    expect(PaymentOrder::first()->status)->toBe('unpaid');
})->with([[202, ['processingStatus' => 'queued']], [429, ['secret' => 'must-not-leak']], [500, []], [200, 'not-json']]);

test('a transaction can pay only one order even when the first booking is cancelled', function () {
    Http::fake(['https://links.et/api/verify' => Http::response($this->receipt)]);
    $first = ($this->open)()->json('pid');
    $this->postJson('/api/payments/'.$first.'/telebirr', ['reference' => 'FAKE1234AB', 'consent' => true])->assertOk();
    $this->postJson('/api/bookings/'.$this->booking.'/cancel')->assertOk();
    $this->booking = $this->postJson('/api/bookings', ['type' => 'desk', 'resource_pid' => $this->desk->pid, 'start_datetime' => '2026-12-17T09:00', 'end_datetime' => '2026-12-17T10:00', 'request_key' => (string) Str::uuid()])->assertCreated()->json('pid');
    $second = ($this->open)()->json('pid');
    $this->postJson('/api/payments/'.$second.'/telebirr', ['reference' => 'FAKE1234AB', 'consent' => true])->assertConflict();
    Http::assertSentCount(1); expect(PaymentOrder::where('status', 'paid')->count())->toBe(1);
});

test('cancellation during network verification prevents payment acceptance', function () {
    $pid = ($this->open)()->json('pid');
    Http::fake(function () { Booking::where('pid', $this->booking)->update(['status' => 'cancelled']); return Http::response($this->receipt); });
    $this->postJson('/api/payments/'.$pid.'/telebirr', ['reference' => 'FAKE1234AB', 'consent' => true])->assertConflict();
    expect(PaymentOrder::first()->status)->toBe('unpaid');
});

test('receipt input consent and monthly allowance are checked before provider access', function () {
    $pid = ($this->open)()->json('pid');
    $this->postJson('/api/payments/'.$pid.'/telebirr', ['reference' => 'https://untrusted.test', 'consent' => true])->assertUnprocessable();
    $this->postJson('/api/payments/'.$pid.'/telebirr', ['reference' => 'FAKE1234AB', 'consent' => false])->assertUnprocessable();
    foreach (range(1, 180) as $i) RateLimiter::hit('links-month:2026-12', 86400);
    $this->postJson('/api/payments/'.$pid.'/telebirr', ['reference' => 'FAKE1234AB', 'consent' => true])->assertStatus(429);
    Http::assertNothingSent();
});

test('paid history stays visible after cancellation without claiming a refund', function () {
    Http::fake(['https://links.et/api/verify' => Http::response($this->receipt)]);
    $pid = ($this->open)()->json('pid');
    $this->postJson('/api/payments/'.$pid.'/telebirr', ['reference' => 'FAKE1234AB', 'consent' => true])->assertOk();
    $this->getJson('/api/bookings')->assertJsonPath('data.0.payment_status', 'paid');
    $this->postJson('/api/bookings/'.$this->booking.'/cancel')->assertOk()->assertJsonPath('payment_status', 'paid');
    $this->getJson('/api/bookings/'.$this->booking.'/payment')->assertJsonPath('order.status', 'paid');
    expect(PaymentOrder::first()->verified_reference)->toBe('FAKE1234AB');
});

test('connection errors do not leak credential or receipt response details', function () {
    Http::fake(fn () => throw new \Illuminate\Http\Client\ConnectionException('synthetic-key: private error body'));
    $pid = ($this->open)()->json('pid');
    $response = $this->postJson('/api/payments/'.$pid.'/telebirr', ['reference' => 'FAKE1234AB', 'consent' => true])->assertStatus(503);
    expect($response->getContent())->not->toContain('synthetic-key')->not->toContain('private error body');
    expect(PaymentOrder::first()->status)->toBe('unpaid');
});
