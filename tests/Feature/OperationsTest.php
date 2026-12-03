<?php

use App\Models\{Booking, Desk, MaintenancePeriod, User};
use Illuminate\Support\Str;

beforeEach(function () {
    $this->travelTo(\Carbon\Carbon::parse('2026-12-02 05:00:00', 'UTC'));
    $this->seed(\Database\Seeders\DemoSeeder::class);
    $this->member = User::where('email', 'member@example.test')->first();
    $this->manager = User::where('email', 'manager@example.test')->first();
    $this->admin = User::where('email', 'admin@example.test')->first();
    $this->desk = Desk::where('name', 'Window desk')->orderBy('id')->firstOrFail();
    $this->hour = ['type' => 'desk', 'resource_pid' => $this->desk->pid, 'start_datetime' => '2026-12-03T09:00', 'end_datetime' => '2026-12-03T10:00', 'request_key' => (string) Str::uuid()];
    $this->maintenance = ['type' => 'desk', 'resource_pid' => $this->desk->pid, 'starts_at' => '2026-12-03T09:30', 'ends_at' => '2026-12-03T10:30', 'reason' => 'Private electrical inspection'];
});

test('maintenance blocks quotes and bookings without exposing private notes', function () {
    $period = $this->actingAs($this->manager)->postJson('/api/maintenance', $this->maintenance)->assertCreated()->json('pid');
    $this->actingAs($this->member)->postJson('/api/quote', $this->hour)->assertConflict();
    $this->postJson('/api/bookings', $this->hour)->assertConflict();
    $response = $this->getJson('/api/availability/week?'.http_build_query(['type' => 'desk', 'resource_pid' => $this->desk->pid, 'date' => '2026-12-03']))->assertOk()->assertJsonCount(7, 'days');
    expect(json_encode($response->json()))->not->toContain('Private electrical inspection');
    expect(collect($response->json('days.0.slots'))->firstWhere('start', '2026-12-03T09:30'))->toMatchArray(['available' => false, 'reason' => 'maintenance']);
    $this->getJson('/api/maintenance?type=desk&resource_pid='.$this->desk->pid)->assertForbidden();
    $this->postJson('/api/maintenance/'.$period.'/cancel')->assertForbidden();
    $this->actingAs($this->manager)->postJson('/api/maintenance/'.$period.'/cancel')->assertOk();
    $this->actingAs($this->member)->postJson('/api/bookings', $this->hour)->assertCreated();
});

test('maintenance cannot silently displace bookings or cross manager boundaries', function () {
    $this->actingAs($this->member)->postJson('/api/bookings', $this->hour)->assertCreated();
    $this->actingAs($this->manager)->postJson('/api/maintenance', $this->maintenance)->assertConflict();
    $other = User::factory()->create(); $other->forceFill(['role' => 'space_manager'])->save();
    $this->actingAs($other)->postJson('/api/maintenance', $this->maintenance)->assertForbidden();
    expect(Booking::first()->status->value)->toBe('confirmed'); expect(MaintenancePeriod::count())->toBe(0);
});

test('desk passes use fixed server rates preserve basis and conflict with hourly reservations', function () {
    $this->desk->update(['daily_rate' => '800.25', 'monthly_rate' => '12000.50']);
    $input = ['type' => 'desk', 'resource_pid' => $this->desk->pid, 'rate_basis' => 'day', 'date' => '2026-12-03', 'request_key' => (string) Str::uuid()];
    $this->actingAs($this->member)->postJson('/api/pass-quote', $input)->assertOk()->assertJsonPath('total_amount', '800.25')->assertJsonPath('end_datetime', '2026-12-03T19:00');
    $pid = $this->postJson('/api/bookings', $input + ['total_amount' => '0.01'])->assertCreated()->assertJsonPath('rate_basis', 'day')->json('pid');
    $this->postJson('/api/bookings', $input)->assertCreated()->assertJsonPath('pid', $pid);
    $this->postJson('/api/bookings', $this->hour)->assertConflict();
    $this->desk->update(['daily_rate' => '900.00']);
    $this->getJson('/api/bookings/'.$pid)->assertJsonPath('total_amount', '800.25');
    $this->postJson('/api/bookings/'.$pid.'/cancel')->assertOk();
    $this->postJson('/api/bookings', $this->hour)->assertCreated();
});

test('monthly passes clamp month ends and block every intervening reservation', function () {
    $this->desk->update(['monthly_rate' => '12000.50']);
    $data = ['type' => 'desk', 'resource_pid' => $this->desk->pid, 'rate_basis' => 'month', 'date' => '2027-01-31', 'request_key' => (string) Str::uuid()];
    $this->actingAs($this->member)->postJson('/api/pass-quote', $data)->assertOk()->assertJsonPath('renewal_date', '2027-02-28')->assertJsonPath('end_datetime', '2027-02-27T16:00');
    $this->postJson('/api/bookings', $data)->assertCreated();
    $this->postJson('/api/bookings', array_replace($this->hour, ['start_datetime' => '2027-02-08T09:00', 'end_datetime' => '2027-02-08T10:00']))->assertConflict();
});

test('passes reject unconfigured rates closed starts and scheduled maintenance', function () {
    $this->desk->update(['daily_rate' => null, 'monthly_rate' => null]);
    $data = ['type' => 'desk', 'resource_pid' => $this->desk->pid, 'rate_basis' => 'day', 'date' => '2026-12-03'];
    $this->actingAs($this->member)->postJson('/api/pass-quote', $data)->assertUnprocessable();
    $this->desk->update(['daily_rate' => '800.00']);
    $this->actingAs($this->manager)->postJson('/api/maintenance', $this->maintenance)->assertCreated();
    $this->actingAs($this->member)->postJson('/api/pass-quote', $data)->assertConflict();
    $hours = $this->desk->space->opening_hours; $hours['friday'] = []; $this->desk->space->update(['opening_hours' => $hours]);
    $this->postJson('/api/pass-quote', array_replace($data, ['date' => '2026-12-04']))->assertUnprocessable();
});

test('administrator accounts require current password and safe role assignment', function () {
    $data = ['name' => 'New manager', 'email' => 'new-manager@example.test', 'role' => 'space_manager', 'password' => 'new-account-password', 'password_confirmation' => 'new-account-password', 'current_password' => 'Coworking-demo-2026'];
    $this->actingAs($this->member)->postJson('/api/admin/users', $data)->assertForbidden();
    $this->actingAs($this->admin)->postJson('/api/admin/users', array_replace($data, ['current_password' => 'incorrect']))->assertUnprocessable();
    $response = $this->postJson('/api/admin/users', $data)->assertCreated()->assertJsonPath('role', 'space_manager');
    expect(array_keys($response->json()))->toBe(['pid', 'name', 'email', 'role']);
    $this->patchJson('/api/admin/users/'.$this->admin->pid, ['role' => 'member', 'current_password' => 'Coworking-demo-2026'])->assertUnprocessable();
    $this->patchJson('/api/admin/users/'.$this->manager->pid, ['role' => 'member', 'current_password' => 'Coworking-demo-2026'])->assertUnprocessable();
    $this->patchJson('/api/admin/users/'.$response->json('pid'), ['role' => 'member', 'current_password' => 'Coworking-demo-2026'])->assertOk();
});


test('example pass rates are opt-in and limited to the labeled fictional spaces', function () {
    config(['app.demo_catalog' => false]);
    $this->artisan('coworking:demo-pass-rates --apply')->assertFailed();
    config(['app.demo_catalog' => true]);
    $this->desk->space->update(['location' => 'Bole, Addis Ababa (demo)']);
    $this->desk->update(['daily_rate' => null, 'monthly_rate' => '20000.00']);
    $this->artisan('coworking:demo-pass-rates')->assertSuccessful(); expect($this->desk->fresh()->daily_rate)->toBeNull();
    $this->artisan('coworking:demo-pass-rates --apply')->assertSuccessful();
    expect($this->desk->fresh()->daily_rate)->toBe('720.00'); expect($this->desk->fresh()->monthly_rate)->toBe('20000.00');
});
