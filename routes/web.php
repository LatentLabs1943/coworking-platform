<?php
use Illuminate\Support\Facades\Route;
Route::view('/','app')->name('home');
Route::view('/dashboard','app');
Route::view('/password-reset/{token}','app');
require __DIR__.'/auth.php';
