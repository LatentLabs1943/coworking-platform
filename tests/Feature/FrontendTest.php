<?php

use App\Models\User;

test('session bootstrap is private and only exposes the public member fields', function () {
    config(['app.demo_catalog' => true, 'mail.default' => 'log']);
    $guest = $this->getJson('/bootstrap')->assertOk()->assertJsonPath('user', null)
        ->assertJsonPath('demo_catalog', true)->assertJsonPath('recovery_enabled', false);
    expect($guest->json('csrf_token'))->toBeString()->not->toBeEmpty();
    expect($guest->headers->get('Cache-Control'))->toContain('no-store', 'private');
    $user = User::factory()->create(['role' => 'member']);
    $response = $this->actingAs($user)->getJson('/bootstrap')->assertOk();
    expect(array_keys($response->json('user')))->toBe(['pid', 'name', 'email', 'role']);
    $response->assertJsonPath('user.pid', $user->pid)->assertJsonPath('user.role', 'member');
});

test('frontend routes serve the React shell while unknown API routes stay API errors', function () {
    foreach (['/', '/spaces', '/reservations', '/studio', '/admin', '/dashboard', '/password-reset/example-token'] as $path) {
        $response = $this->get($path)->assertOk();
        $html = file_get_contents($response->baseResponse->getFile()->getPathname());
        expect($html)->toContain('id="root"')->not->toContain('csrf-token');
    }
    $this->getJson('/api/not-a-route')->assertNotFound();
});
