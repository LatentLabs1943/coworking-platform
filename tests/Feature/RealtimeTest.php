<?php

use App\Models\{Booking, Desk, User};
use App\Services\RealtimeUpdates;
use Illuminate\Support\Facades\{Broadcast, DB, Log};
use Illuminate\Support\Str;

beforeEach(function () {
    $this->travelTo(\Carbon\Carbon::parse('2026-12-02 05:00:00', 'UTC'));
    $this->seed(\Database\Seeders\DemoSeeder::class);
    $this->member = User::where('email', 'member@example.test')->firstOrFail();
    $this->manager = User::where('email', 'manager@example.test')->firstOrFail();
    $this->desk = Desk::where('name', 'Window desk')->orderBy('id')->firstOrFail();
    config(['coworking.realtime_enabled' => true, 'broadcasting.connections.reverb.key' => 'test-app-key',
        'broadcasting.connections.reverb.secret' => 'test-app-secret', 'broadcasting.connections.reverb.app_id' => '12345']);
    Broadcast::purge('reverb');
    require base_path('routes/channels.php');
    $this->hour = ['type' => 'desk', 'resource_pid' => $this->desk->pid, 'start_datetime' => '2026-12-03T09:00', 'end_datetime' => '2026-12-03T10:00', 'notes' => 'Private member note', 'request_key' => (string) Str::uuid()];
});

test('channel authorization is scoped to visible spaces assigned studios and the account owner', function () {
    // Use the real SDK's local HMAC signer; no provider connection is made.
    $channel = 'private-availability.'.$this->desk->space->pid;
    $request = ['socket_id' => '123.456', 'channel_name' => $channel];
    $this->postJson('/api/realtime/auth', $request)->assertUnauthorized();
    $result = $this->actingAs($this->member)->postJson('/api/realtime/auth', $request)->assertOk();
    $result->assertJsonPath('auth', 'test-app-key:'.hash_hmac('sha256', '123.456:'.$channel, 'test-app-secret'));
    expect($result->headers->get('Cache-Control'))->toContain('no-store', 'private');
    $this->postJson('/api/realtime/auth', array_replace($request, ['channel_name' => 'private-studio.'.$this->desk->space->pid]))->assertForbidden();
    $this->postJson('/api/realtime/auth', array_replace($request, ['channel_name' => 'private-reservations.'.$this->manager->pid]))->assertForbidden();
    $this->postJson('/api/realtime/auth', array_replace($request, ['channel_name' => 'private-reservations.'.$this->member->pid]))->assertOk();
    $this->actingAs($this->manager)->postJson('/api/realtime/auth', array_replace($request, ['channel_name' => 'private-studio.'.$this->desk->space->pid]))->assertOk();
    $other = User::factory()->create(['role' => 'space_manager']);
    $this->actingAs($other)->postJson('/api/realtime/auth', array_replace($request, ['channel_name' => 'private-studio.'.$this->desk->space->pid]))->assertForbidden();
    $this->desk->space->update(['status' => 'inactive']);
    $this->actingAs($this->member)->postJson('/api/realtime/auth', $request)->assertForbidden();
    $this->actingAs($this->manager)->postJson('/api/realtime/auth', $request)->assertOk();
    $this->postJson('/api/realtime/auth', array_replace($request, ['channel_name' => 'presence-members']))->assertUnprocessable();
});

test('bootstrap exposes only public socket configuration and disabled mode performs no broadcast', function () {
    $response = $this->getJson('/bootstrap')->assertOk()->assertJsonPath('realtime.key', 'test-app-key');
    expect($response->getContent())->not->toContain('test-app-secret', '12345');
    config(['coworking.realtime_enabled' => false]);
    $this->getJson('/bootstrap')->assertJsonPath('realtime', null);
    Broadcast::shouldReceive('connection')->never();
    $this->actingAs($this->member)->postJson('/api/bookings', $this->hour)->assertCreated();
    $this->postJson('/api/realtime/auth', ['socket_id' => '123.456', 'channel_name' => 'private-reservations.'.$this->member->pid])->assertStatus(503);
});

test('committed booking changes send identifiers only and idempotent replays do not publish again', function () {
    $publisher = Mockery::mock();
    Broadcast::shouldReceive('connection')->with('reverb')->andReturn($publisher);
    $publisher->shouldReceive('broadcast')->twice()->withArgs(function ($channels, $event, $payload) {
        expect($event)->toBe('availability.changed');
        expect($payload)->toBe(['resource_pid' => $this->desk->pid, 'type' => 'desk']);
        expect(array_map('strval', $channels))->toBe(['private-availability.'.$this->desk->space->pid, 'private-studio.'.$this->desk->space->pid, 'private-reservations.'.$this->member->pid]);
        expect(Booking::count())->toBe(1);
        return true;
    });
    $pid = $this->actingAs($this->member)->postJson('/api/bookings', $this->hour)->assertCreated()->json('pid');
    $this->postJson('/api/bookings', $this->hour)->assertCreated();
    $this->postJson('/api/bookings/'.$pid.'/cancel')->assertOk();
    $this->postJson('/api/bookings/'.$pid.'/cancel')->assertOk();
});

test('rolled back transactions publish nothing and provider failures cannot undo a booking', function () {
    $publisher = Mockery::mock(); Broadcast::shouldReceive('connection')->with('reverb')->once()->andReturn($publisher);
    $publisher->shouldReceive('broadcast')->once()->andThrow(new RuntimeException('private-provider-body test-app-secret'));
    Log::spy();
    try { DB::transaction(function () { app(RealtimeUpdates::class)->resource($this->desk); throw new RuntimeException('rollback'); }); }
    catch (RuntimeException $error) { expect($error->getMessage())->toBe('rollback'); }
    $this->actingAs($this->member)->postJson('/api/bookings', $this->hour)->assertCreated();
    expect(Booking::count())->toBe(1);
    Log::shouldHaveReceived('warning')->with('Real-time update unavailable; committed data is unaffected.')->once();
});

test('maintenance changes publish after commit without exposing its reason', function () {
    $publisher = Mockery::mock(); Broadcast::shouldReceive('connection')->with('reverb')->andReturn($publisher);
    $publisher->shouldReceive('broadcast')->twice()->withArgs(fn ($channels, $event, $payload) => count($channels) === 2 && $event === 'availability.changed' && $payload === ['resource_pid' => $this->desk->pid, 'type' => 'desk']);
    $period = $this->actingAs($this->manager)->postJson('/api/maintenance', ['type' => 'desk', 'resource_pid' => $this->desk->pid, 'starts_at' => '2026-12-03T11:00', 'ends_at' => '2026-12-03T12:00', 'reason' => 'Private reason'])->assertCreated()->json('pid');
    $this->postJson('/api/maintenance/'.$period.'/cancel')->assertOk();
    $this->postJson('/api/maintenance/'.$period.'/cancel')->assertOk();
});

test('only administrators can send a bounded diagnostic invalidation without creating records', function () {
    $before = Booking::count(); $admin = User::where('email', 'admin@example.test')->firstOrFail();
    $publisher = Mockery::mock(); Broadcast::shouldReceive('connection')->with('reverb')->once()->andReturn($publisher);
    $publisher->shouldReceive('broadcast')->once()->withArgs(fn ($channels, $event, $payload) => count($channels) === 2 && $event === 'availability.changed' && $payload === ['resource_pid' => null, 'type' => null]);
    $data = ['space_pid' => $this->desk->space->pid];
    $this->actingAs($this->member)->postJson('/api/admin/realtime/probe', $data)->assertForbidden();
    $this->actingAs($admin)->postJson('/api/admin/realtime/probe', $data)->assertOk();
    expect(Booking::count())->toBe($before);
});

test('Reverb public configuration points to the TLS application origin rather than its private publish port', function () {
    config(['app.url' => 'https://coworking.example.test:8443']);
    expect(RealtimeUpdates::publicConfig())->toBe(['key' => 'test-app-key', 'host' => 'coworking.example.test', 'port' => 8443, 'scheme' => 'https']);
    expect(config('broadcasting.connections.reverb.options'))->toBe(['host' => '127.0.0.1', 'port' => 8080, 'scheme' => 'http', 'useTLS' => false]);
});
