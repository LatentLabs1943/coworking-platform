<?php
use App\Models\{Booking, BookingMail, Desk, User};
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;

beforeEach(function () {
    Http::preventStrayRequests();
    $this->travelTo(\Carbon\Carbon::parse('2026-12-02 05:00:00', 'UTC'));
    $this->seed(\Database\Seeders\DemoSeeder::class);
    $this->member = User::where('email', 'member@example.test')->first(); $this->member->update(['email' => 'member@example.com']);
    $this->admin = User::where('email', 'admin@example.test')->first();
    $desk = Desk::first();
    $this->payload = ['type' => 'desk', 'resource_pid' => $desk->pid, 'start_datetime' => '2026-12-03T09:00', 'end_datetime' => '2026-12-03T10:00', 'request_key' => (string) Str::uuid()];
    config(['mail.default' => 'brevo', 'mail.from.address' => 'sender@example.com', 'mail.from.name' => 'Coworking', 'services.brevo.key' => 'test-only-key', 'coworking.email_enabled' => true, 'app.demo_catalog' => true]);
});

test('confirmation and cancellation are recorded once and sent with demo labels', function () {
    Http::fake(['api.brevo.com/*' => Http::response(['messageId' => 'test-id'], 201)]);
    $pid = $this->actingAs($this->member)->postJson('/api/bookings', $this->payload)->assertCreated()->json('pid');
    $this->postJson('/api/bookings', $this->payload)->assertCreated();
    expect(BookingMail::count())->toBe(1); expect(BookingMail::first()->status)->toBe('sent'); Http::assertSentCount(1);
    Http::assertSent(fn ($request) => $request->hasHeader('api-key', 'test-only-key') && str_starts_with($request['subject'], '[DEMO]') && str_contains($request['htmlContent'], 'fictional spaces'));
    $this->postJson('/api/bookings/'.$pid.'/cancel')->assertOk(); $this->postJson('/api/bookings/'.$pid.'/cancel')->assertOk();
    expect(BookingMail::count())->toBe(2); Http::assertSentCount(2);
    $this->getJson('/api/admin/booking-mail')->assertForbidden();
    $this->actingAs($this->admin)->getJson('/api/admin/booking-mail')->assertOk()->assertJsonCount(2, 'data')->assertJsonPath('enabled', true);
});

test('provider failure preserves the booking and retry skips obsolete confirmations', function () {
    Http::fake(['api.brevo.com/*' => Http::response(['message' => 'Secret provider details'], 503)]);
    $response = $this->actingAs($this->member)->postJson('/api/bookings', $this->payload)->assertCreated();
    expect(Booking::first()->status->value)->toBe('confirmed'); expect(BookingMail::first()->status)->toBe('failed');
    expect($response->getContent())->not->toContain('Secret provider details', 'test-only-key');
    $mail = BookingMail::first();
    $this->actingAs($this->admin)->postJson('/api/admin/booking-mail/'.$mail->pid.'/retry', ['current_password' => 'bad'])->assertUnprocessable();
    Http::fake(['api.brevo.com/*' => Http::response(['messageId' => 'test-id'], 201)]);
    $this->actingAs($this->member)->postJson('/api/bookings/'.$response->json('pid').'/cancel')->assertOk();
    $this->actingAs($this->admin)->postJson('/api/admin/booking-mail/'.$mail->pid.'/retry', ['current_password' => 'Coworking-demo-2026'])->assertOk()->assertJsonPath('status', 'superseded');
});

test('disabled delivery creates no historical emails and is truthful in bootstrap', function () {
    config(['coworking.email_enabled' => false]);
    $this->actingAs($this->member)->postJson('/api/bookings', $this->payload)->assertCreated();
    expect(BookingMail::count())->toBe(0); Http::assertNothingSent();
    $this->getJson('/bootstrap')->assertJsonPath('recovery_enabled', false);
});

test('HTTPS password recovery does not reveal whether an email exists', function () {
    Http::fake(['api.brevo.com/*' => Http::response(['messageId' => 'reset-test'], 201)]);
    $first = $this->postJson('/forgot-password', ['email' => $this->member->email])->assertOk()->json();
    $second = $this->postJson('/forgot-password', ['email' => 'absent@example.com'])->assertOk()->json();
    expect($first)->toBe($second);
    Http::assertSent(fn ($request) => str_contains($request['htmlContent'], '/password-reset/'));
});

test('password recovery omits empty optional recipient names from the Brevo payload', function () {
    Http::fake(function ($request) {
        $recipient = $request['to'][0];
        return array_key_exists('name', $recipient) && $recipient['name'] === ''
            ? Http::response(['code' => 'missing_parameter', 'message' => 'name is missing in to'], 400)
            : Http::response(['messageId' => 'reset-test'], 201);
    });
    $this->postJson('/forgot-password', ['email' => $this->member->email])->assertOk();
    Http::assertSent(fn ($request) => array_is_list($request['to'])
        && $request['to'][0] === ['email' => $this->member->email]);
});

test('email rejection diagnostics classify failures without logging provider secrets', function () {
    \Illuminate\Support\Facades\Log::spy();
    Http::fake(['api.brevo.com/*' => Http::response(['code' => 'permission_denied', 'message' => 'Account not activated; private@example.com secret-provider-body'], 403)]);
    $this->postJson('/forgot-password', ['email' => $this->member->email])->assertStatus(503);
    \Illuminate\Support\Facades\Log::shouldHaveReceived('warning')->with('Transactional email provider rejected the message.',
        ['provider' => 'brevo', 'http_status' => 403, 'provider_code' => 'permission_denied', 'category' => 'account_approval'])->once();
    \Illuminate\Support\Facades\Log::shouldHaveReceived('warning')->with('Password recovery email delivery failed.',
        ['exception_type' => \Symfony\Component\Mailer\Exception\TransportException::class])->once();
});
