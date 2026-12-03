<?php
use Illuminate\Support\Facades\Route;
use Illuminate\Http\Request;

// The frontend is a static React build; session-specific data is never embedded in it.
$frontend = fn () => response()->file(public_path('spa/index.html'), ['Cache-Control' => 'no-cache']);
Route::get('/', $frontend)->name('home');
Route::get('/dashboard', $frontend);
Route::get('/password-reset/{token}', $frontend);
Route::get('/bootstrap', function (Request $request) {
    return response()->json([
        'csrf_token' => csrf_token(),
        'user' => $request->user()?->only(['pid', 'name', 'email', 'role']),
        'demo_catalog' => (bool) config('app.demo_catalog'),
        'recovery_enabled' => !in_array(config('mail.default'), ['log', 'array']),
    ])->header('Cache-Control', 'no-store, private');
});
if(app()->environment(['local','testing'])) Route::view('/_responsive','responsive');
require __DIR__.'/auth.php';
