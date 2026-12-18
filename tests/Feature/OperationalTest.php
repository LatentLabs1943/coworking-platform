<?php
use Illuminate\Support\Facades\{DB,Log,Route};

test('readiness checks the database and returns no configuration or records',function(){
    $this->getJson('/ready')->assertOk()->assertExactJson(['status'=>'ready'])->assertHeader('Cache-Control','no-store, private');
    DB::shouldReceive('select')->once()->with('select 1')->andThrow(new RuntimeException('password=synthetic-private-host'));
    $this->getJson('/ready')->assertStatus(503)->assertExactJson(['status'=>'unavailable']);
});
test('private API responses and reset pages prevent caching and referrer leakage',function(){
    $this->getJson('/api/spaces')->assertOk()->assertHeader('Cache-Control','no-store, private')->assertHeader('X-Content-Type-Options','nosniff')->assertHeader('X-Frame-Options','DENY');
    $this->get('/password-reset/synthetic-token?email=synthetic@example.test')->assertHeader('Referrer-Policy','strict-origin')->assertHeader('Permissions-Policy','camera=(), microphone=(), geolocation=()');
});
test('production exceptions log their type without SQL bindings request URLs or messages',function(){
    $this->app->instance('env','production');config(['app.debug'=>false]);Log::spy();
    Route::get('/operational-test-exception',fn()=>throw new RuntimeException('synthetic-password feedback and reset-token'));
    $response=$this->getJson('/operational-test-exception?token=synthetic-private')->assertStatus(500);
    expect($response->getContent())->not->toContain('synthetic-password','reset-token','synthetic-private');
    Log::shouldHaveReceived('error')->once()->with('Application exception.',['exception_type'=>RuntimeException::class]);
});
