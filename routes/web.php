<?php
use Illuminate\Support\Facades\Route;
Route::view('/','app')->name('home');
Route::view('/dashboard','app');
Route::view('/password-reset/{token}','app');
if(app()->environment(['local','testing'])) Route::view('/_responsive','responsive');
require __DIR__.'/auth.php';
