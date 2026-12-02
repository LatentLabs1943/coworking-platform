<?php

test('new users can register', function () {
    $response = $this->post('/register', [
        'name' => 'Test User',
        'email' => 'test@example.com',
        'password' => 'strong-password',
        'password_confirmation' => 'strong-password',
    ]);

    $this->assertAuthenticated();
    $response->assertCreated();
});
