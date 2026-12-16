<?php
use App\Http\Controllers\{SpaceController,ResourceController,TaxonomyController,BookingController};
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

Route::get('/spaces',[SpaceController::class,'index']);
Route::get('/spaces/{pid}',[SpaceController::class,'show']);
Route::get('/availability',[BookingController::class,'availability']);
Route::get('/availability/week',[BookingController::class,'week'])->middleware('throttle:30,1');
Route::post('/pass-quote',[BookingController::class,'passQuote'])->middleware('throttle:60,1');
Route::post('/quote',[BookingController::class,'quote'])->middleware('throttle:60,1');
Route::get('/amenities',[TaxonomyController::class,'index']);
Route::get('/equipment',[TaxonomyController::class,'index']);
Route::post('/billing/webhooks/polar', \App\Http\Controllers\PolarWebhookController::class)->middleware('throttle:billing-webhooks');
Route::middleware('auth:sanctum')->group(function(){
    Route::get('/billing', [\App\Http\Controllers\BillingController::class,'show']);
    Route::post('/billing/invoices', [\App\Http\Controllers\BillingController::class,'invoice'])->middleware('throttle:payment-orders');
    Route::post('/billing/portal', [\App\Http\Controllers\BillingController::class,'portal'])->middleware('throttle:payment-orders');
    Route::get('/billing/insights', [\App\Http\Controllers\BillingController::class,'insights']);
    Route::get('/billing/export', [\App\Http\Controllers\BillingController::class,'export'])->middleware('throttle:payment-orders');
    Route::get('/bookings/{pid}/payment', [\App\Http\Controllers\PaymentController::class, 'show']);
    Route::post('/bookings/{pid}/payment', [\App\Http\Controllers\PaymentController::class, 'open'])->middleware('throttle:payment-orders');
    Route::post('/payments/{pid}/telebirr', [\App\Http\Controllers\PaymentController::class, 'verify'])->middleware('throttle:receipt-verification');
    Route::post('/realtime/auth', \App\Http\Controllers\RealtimeController::class)->middleware('throttle:60,1');
    Route::post('/admin/realtime/probe', [\App\Http\Controllers\RealtimeController::class, 'probe'])->middleware('throttle:3,1');
    Route::get('/user',fn(Request $r)=>$r->user()->only(['pid','name','email','role']));
    Route::apiResource('spaces',SpaceController::class)->except(['index','show']);
    Route::apiResource('desks',ResourceController::class);
    Route::apiResource('meeting-rooms',ResourceController::class);
    Route::apiResource('amenities',TaxonomyController::class)->except('index');
    Route::apiResource('equipment',TaxonomyController::class)->except('index');
    Route::get('/bookings',[BookingController::class,'index']);
    Route::get('/bookings/{pid}',[BookingController::class,'show']);
    Route::post('/bookings',[BookingController::class,'store'])->middleware('throttle:30,1');
    Route::post('/bookings/{pid}/cancel',[BookingController::class,'cancel'])->middleware('throttle:30,1');
    Route::get('/maintenance',[\App\Http\Controllers\MaintenanceController::class,'index']);
    Route::post('/maintenance',[\App\Http\Controllers\MaintenanceController::class,'store'])->middleware('throttle:30,1');
    Route::post('/maintenance/{pid}/cancel',[\App\Http\Controllers\MaintenanceController::class,'cancel']);
    Route::get('/admin/booking-mail',[\App\Http\Controllers\BookingMailController::class,'index']);
    Route::post('/admin/booking-mail/{pid}/retry',[\App\Http\Controllers\BookingMailController::class,'retry'])->middleware('throttle:10,1');
    Route::get('/admin/users',[\App\Http\Controllers\AccountController::class,'index']);
    Route::post('/admin/users',[\App\Http\Controllers\AccountController::class,'store'])->middleware('throttle:10,1');
    Route::patch('/admin/users/{pid}',[\App\Http\Controllers\AccountController::class,'update'])->middleware('throttle:10,1');
    Route::get('/managers',function(Request $r){
        abort_unless(\App\Services\Access::admin($r->user()),403);
        return \App\Models\User::whereIn('role',['admin','space_manager'])->orderBy('name')->get(['pid','name','role']);
    });
});
