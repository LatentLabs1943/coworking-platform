<?php
use Illuminate\Support\Facades\Route;
use Illuminate\Http\Request;
Route::get('/ready',\App\Http\Controllers\ReadinessController::class);

// The frontend is a static React build; session-specific data is never embedded in it.
$frontend = fn () => response()->file(public_path('spa/index.html'), ['Cache-Control' => 'no-cache']);
Route::get('/', $frontend)->name('home');
Route::get('/dashboard', $frontend);
Route::get('/spaces', $frontend);
Route::get('/reservations', $frontend);
Route::get('/studio', $frontend);
Route::get('/admin', $frontend); // Shell only; every administrator API enforces authorization.
Route::get('/billing', $frontend);
Route::get('/guide', $frontend);
Route::get('/password-reset/{token}', $frontend);
Route::get('/bootstrap', function (Request $request) {
    return response()->json([
        'csrf_token' => csrf_token(),
        'user' => $request->user()?->only(['pid', 'name', 'email', 'role']),
        'demo_catalog' => (bool) config('app.demo_catalog'),
        'realtime' => \App\Services\RealtimeUpdates::publicConfig(),
        'recovery_enabled' => \App\Services\BookingMailDelivery::enabled(),
    ])->header('Cache-Control', 'no-store, private');
});
if(app()->environment(['local','testing'])) Route::view('/_responsive','responsive');
require __DIR__.'/auth.php';
