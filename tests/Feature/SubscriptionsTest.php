<?php
use App\Models\{Booking, Desk, PaymentOrder, SoftwareSubscription, Space, User};
use App\Services\{BookingService, SoftwareBilling};
use Illuminate\Support\Facades\{DB, Http};
use Illuminate\Support\Str;

beforeEach(function () {
    $this->travelTo(\Carbon\Carbon::parse('2026-12-16 07:00:00','UTC'));
    $this->seed(\Database\Seeders\DemoSeeder::class);
    $this->manager = User::where('email','manager@example.test')->firstOrFail();
    $this->member = User::where('email','member@example.test')->firstOrFail();
    $this->org='10000000-0000-4000-8000-000000000001'; $this->product='10000000-0000-4000-8000-000000000002';
    $this->reservationProduct='10000000-0000-4000-8000-000000000003'; $this->checkout='10000000-0000-4000-8000-000000000004';
    $this->remoteOrder='10000000-0000-4000-8000-000000000005'; $this->remoteSubscription='10000000-0000-4000-8000-000000000006';
    $this->customer='10000000-0000-4000-8000-000000000007';
    config(['payments.telebirr_enabled'=>true,'payments.links_api_key'=>'synthetic-key','payments.receiver_number'=>'0911000000','payments.receiver_name'=>'Synthetic Receiver',
        'billing.polar_enabled'=>true,'billing.polar_token'=>'synthetic-sandbox-token','billing.polar_webhook_secret'=>'whsec_'.base64_encode(str_repeat('s',32)),
        'billing.polar_organization_id'=>$this->org,'billing.polar_subscription_product_id'=>$this->product,'billing.polar_reservation_product_id'=>$this->reservationProduct,
        'billing.polar_reservations_approved'=>false]);
    $this->subState=['id'=>$this->remoteSubscription,'created_at'=>now()->toIso8601String(),'modified_at'=>now()->toIso8601String(),'amount'=>900,'currency'=>'usd','recurring_interval'=>'month','recurring_interval_count'=>1,
        'status'=>'active','current_period_start'=>now()->toIso8601String(),'current_period_end'=>now()->addMonthNoOverflow()->toIso8601String(),'product_id'=>$this->product,
        'customer_id'=>$this->customer,'checkout_id'=>$this->checkout,'cancel_at_period_end'=>false,
        'customer'=>['external_id'=>$this->manager->pid,'organization_id'=>$this->org]];
    $this->invoiceState=['id'=>$this->remoteOrder,'created_at'=>now()->toIso8601String(),'paid'=>true,'status'=>'paid','net_amount'=>900,'discount_amount'=>0,'refunded_amount'=>0,
        'currency'=>'usd','product_id'=>$this->product,'customer_id'=>$this->customer,'subscription_id'=>$this->remoteSubscription,'checkout_id'=>$this->checkout,
        'customer'=>['external_id'=>$this->manager->pid,'organization_id'=>$this->org]];
    Http::preventStrayRequests();
    $this->fakePolar = function () {
        Http::fake(function ($request) {
            if (str_contains($request->url(),'/products/')) {
                $recurring = str_ends_with($request->url(),$this->product);
                return Http::response(['id'=>$recurring ? $this->product:$this->reservationProduct,'organization_id'=>$this->org,'is_archived'=>false,'is_recurring'=>$recurring,'recurring_interval'=>$recurring ? 'month':null,'recurring_interval_count'=>$recurring ? 1:null]);
            }
            if ($request->url()==='https://sandbox-api.polar.sh/v1/checkouts/') return Http::response([
                'id'=>$this->checkout,'url'=>'https://sandbox.polar.sh/checkout/synthetic','expires_at'=>now()->addMinutes(20)->toIso8601String(),
                'product_id'=>$request['products'][0],'metadata'=>$request['metadata'],'external_customer_id'=>$request['external_customer_id'],
                'currency'=>'usd','amount'=>$request['prices'][$request['products'][0]][0]['price_amount'],'discount_amount'=>0,'status'=>'open',
            ],201);
            if (str_contains($request->url(),'/subscriptions/')) return Http::response($this->subState);
            if (str_contains($request->url(),'/orders/')) return Http::response($this->invoiceState);
            if (str_contains($request->url(),'/customer-sessions/')) return Http::response(['customer_id'=>$this->customer,'customer_portal_url'=>'https://sandbox.polar.sh/customer-portal/synthetic'],201);
            throw new RuntimeException('Unexpected provider path.');
        });
    };
    $this->webhook = function (string $type='order.paid',string $event='evt_synthetic_1',?string $object=null,array $overrides=[]) {
        $object ??= str_starts_with($type,'order.') ? $this->remoteOrder:$this->remoteSubscription;
        $body=json_encode(['type'=>$type,'data'=>['id'=>$object]],JSON_UNESCAPED_SLASHES);
        $timestamp=$overrides['HTTP_WEBHOOK_TIMESTAMP'] ?? (string) now()->timestamp;
        $signature=base64_encode(hash_hmac('sha256',$event.'.'.$timestamp.'.'.$body,str_repeat('s',32),true));
        return $this->call('POST','/api/billing/webhooks/polar',[],[],[],array_merge(['CONTENT_TYPE'=>'application/json','HTTP_ACCEPT'=>'application/json',
            'HTTP_WEBHOOK_ID'=>$event,'HTTP_WEBHOOK_TIMESTAMP'=>$timestamp,'HTTP_WEBHOOK_SIGNATURE'=>'v1,'.$signature,'HTTP_WEBHOOK_API_VERSION'=>'2026-10'],$overrides),$body);
    };
    $this->localReceipt = fn (string $reference,int $amount=900) => ['ok'=>true,'providerKey'=>'telebirr','receipt'=>[
        'source'=>'telebirr-html','transactionStatus'=>'Completed','receiptNo'=>$reference,'creditedPartyName'=>'Synthetic Receiver',
        'creditedPartyAccountNo'=>'251911****00','settledAmount'=>$amount.' Birr','paymentDate'=>now('Africa/Addis_Ababa')->format('d-m-Y H:i:s')],
        'receiverCheck'=>['match'=>true,'account'=>'match','name'=>'match'],'amountCheck'=>['match'=>true,'result'=>'exact','paid'=>$amount,'expected'=>$amount]];
    $this->actingAs($this->manager);
});

test('a new unmodified Polar subscription settles once using its creation timestamp', function () {
    ($this->fakePolar)();
    $this->postJson('/api/billing/invoices',['method'=>'global','consent'=>true])->assertOk();
    $this->subState['modified_at']=null;
    ($this->webhook)('subscription.created','evt_new_subscription')->assertStatus(202);
    $this->getJson('/api/billing')->assertJsonPath('active',false);
    ($this->webhook)('order.paid','evt_new_paid')->assertStatus(202);
    $this->getJson('/api/billing')->assertJsonPath('active',true)->assertJsonPath('invoices.0.status','paid');
    expect(SoftwareSubscription::first()->provider_modified_at->toIso8601String())->toBe($this->subState['created_at']);
    ($this->webhook)('order.paid','evt_new_paid')->assertStatus(202);
    expect(PaymentOrder::count())->toBe(1)->and(SoftwareSubscription::count())->toBe(1);
});

test('missing or invalid subscription creation timestamps cannot replace a null modification timestamp', function () {
    ($this->fakePolar)();
    $this->postJson('/api/billing/invoices',['method'=>'global','consent'=>true])->assertOk();
    $this->subState['modified_at']=null;
    foreach ([null,'invalid',now()->addHour()->toIso8601String()] as $created) {
        $this->subState['created_at']=$created;
        ($this->webhook)()->assertStatus(503);
        expect(SoftwareSubscription::count())->toBe(0);
        expect(DB::table('billing_webhook_receipts')->count())->toBe(0);
        $this->getJson('/api/billing')->assertJsonPath('active',false)->assertJsonPath('invoices.0.status','unpaid');
    }
});

test('local software invoice grants one month once and manual renewal extends the paid period', function () {
    $this->postJson('/api/billing/invoices',['method'=>'local','consent'=>false])->assertUnprocessable();
    $pid=$this->postJson('/api/billing/invoices',['method'=>'local','consent'=>true,'amount_minor'=>1])->assertOk()->assertJsonPath('amount','900.00')->assertJsonPath('purpose','software_subscription')->json('pid');
    $this->getJson('/api/billing/insights')->assertStatus(402);
    Http::fake(['https://links.et/api/verify'=>fn ($r) => Http::response(($this->localReceipt)($r['reference']))]);
    $this->postJson('/api/payments/'.$pid.'/telebirr',['reference'=>'LOCAL123AB','consent'=>true])->assertOk()->assertJsonPath('status','paid');
    $end=SoftwareSubscription::first()->current_period_end->toIso8601String();
    expect($end)->toBe(now()->addMonthNoOverflow()->toIso8601String());
    $this->postJson('/api/payments/'.$pid.'/telebirr',['reference'=>'LOCAL123AB','consent'=>true])->assertOk();
    expect(SoftwareSubscription::first()->current_period_end->toIso8601String())->toBe($end);
    $second=$this->postJson('/api/billing/invoices',['method'=>'local','consent'=>true])->assertOk()->json('pid');
    expect($second)->not->toBe($pid);
    $this->postJson('/api/payments/'.$second.'/telebirr',['reference'=>'LOCAL456AB','consent'=>true])->assertOk();
    expect(SoftwareSubscription::first()->current_period_end->toIso8601String())->toBe(now()->addMonthsNoOverflow(2)->toIso8601String());
});

test('members cannot buy operator plans and paid plans never grant a manager role', function () {
    $this->actingAs($this->member)->postJson('/api/billing/invoices',['method'=>'local','consent'=>true])->assertForbidden();
    SoftwareSubscription::create(['user_id'=>$this->member->id,'provider'=>'telebirr','status'=>'active','current_period_end'=>now()->addMonth()]);
    $this->getJson('/api/billing/insights')->assertForbidden();
    expect($this->member->fresh()->role->value)->toBe('member'); Http::assertNothingSent();
});

test('receipt uniqueness spans reservation and software subscription invoices', function () {
    $booking=app(BookingService::class)->create($this->manager,['type'=>'desk','resource_pid'=>Desk::first()->pid,'start_datetime'=>'2026-12-17T09:00','end_datetime'=>'2026-12-17T10:00','request_key'=>(string)Str::uuid()]);
    $reservation=$this->postJson('/api/bookings/'.$booking->pid.'/payment',[])->assertOk()->json('pid');
    Http::fake(['https://links.et/api/verify'=>Http::response(($this->localReceipt)('SHARED12AB',120))]);
    $this->postJson('/api/payments/'.$reservation.'/telebirr',['reference'=>'SHARED12AB','consent'=>true])->assertOk();
    $software=$this->postJson('/api/billing/invoices',['method'=>'local','consent'=>true])->assertOk()->json('pid');
    $this->postJson('/api/payments/'.$software.'/telebirr',['reference'=>'SHARED12AB','consent'=>true])->assertConflict();
    expect(SoftwareSubscription::count())->toBe(0);
});

test('sandbox checkout owns the product price customer URLs and replay behavior', function () {
    ($this->fakePolar)();
    $pid=$this->postJson('/api/billing/invoices',['method'=>'global','consent'=>true,'amount_minor'=>1,'success_url'=>'https://untrusted.test'])->assertOk()->assertJsonPath('currency','USD')->assertJsonPath('amount','9.00')->json('pid');
    $this->postJson('/api/billing/invoices',['method'=>'global','consent'=>true])->assertOk()->assertJsonPath('pid',$pid);
    Http::assertSentCount(2);
    Http::assertSent(fn ($r) => $r->url()==='https://sandbox-api.polar.sh/v1/checkouts/' && $r['external_customer_id']===$this->manager->pid
        && $r['prices'][$this->product][0]['price_amount']===900 && $r['allow_trial']===false && $r['allow_discount_codes']===false
        && !str_contains($r['success_url'],'untrusted') && !isset($r['customer_email']) && $r->hasHeader('Polar-Version','2026-10'));
    expect(SoftwareBilling::active($this->manager))->toBeFalse();
    $this->postJson('/api/payments/'.$pid.'/telebirr',['reference'=>'LOCAL123AB','consent'=>true])->assertConflict();
});

test('unknown checkout outcome blocks blind duplicate creation', function () {
    $this->checkoutAttempts=0;
    Http::fake(function ($r) {
        if (str_contains($r->url(),'/products/')) return Http::response(['id'=>$this->product,'organization_id'=>$this->org,'is_archived'=>false,'is_recurring'=>true,'recurring_interval'=>'month','recurring_interval_count'=>1]);
        $this->checkoutAttempts++;
        throw new \Illuminate\Http\Client\ConnectionException('private-token must not appear');
    });
    $response=$this->postJson('/api/billing/invoices',['method'=>'global','consent'=>true])->assertStatus(503);
    expect($response->getContent())->not->toContain('private-token');
    expect(PaymentOrder::first()->checkout_state)->toBe('review');
    $this->postJson('/api/billing/invoices',['method'=>'global','consent'=>true])->assertConflict();
    expect($this->checkoutAttempts)->toBe(1); Http::assertSentCount(1);
});

test('webhooks reject bad signatures old timestamps and unexpected API versions before provider access', function ($headers,int $expected) {
    ($this->webhook)('order.paid','evt_bad',null,$headers)->assertStatus($expected);
    Http::assertNothingSent(); expect(DB::table('billing_webhook_receipts')->count())->toBe(0);
})->with([
    [['HTTP_WEBHOOK_SIGNATURE'=>'v1,forged'],403],
    [['HTTP_WEBHOOK_TIMESTAMP'=>'1'],403],
    [['HTTP_WEBHOOK_TIMESTAMP'=>'1000000000'],403],
    [['HTTP_WEBHOOK_TIMESTAMP'=>'9999999999'],403],
    [['HTTP_WEBHOOK_API_VERSION'=>'2027-01'],400],
    [['HTTP_WEBHOOK_ID'=>'invalid.id'],403],
]);

test('paid invoice activates a current subscription and exact webhook replay is idempotent', function () {
    ($this->fakePolar)(); $this->postJson('/api/billing/invoices',['method'=>'global','consent'=>true])->assertOk();
    ($this->webhook)()->assertStatus(202);
    expect(SoftwareBilling::active($this->manager))->toBeTrue(); expect(PaymentOrder::first()->status)->toBe('paid');
    $sent=count(Http::recorded()); ($this->webhook)()->assertStatus(202); expect(count(Http::recorded()))->toBe($sent);
    expect(DB::table('billing_webhook_receipts')->count())->toBe(1);
    $this->getJson('/api/billing/insights')->assertOk();
});

test('active subscription event does not grant an unpaid invoice and event ID cannot change payload', function () {
    ($this->fakePolar)(); $this->postJson('/api/billing/invoices',['method'=>'global','consent'=>true])->assertOk();
    ($this->webhook)('subscription.active')->assertStatus(202);
    expect(SoftwareBilling::active($this->manager))->toBeFalse();
    ($this->webhook)('order.paid')->assertBadRequest();
    expect(PaymentOrder::first()->status)->toBe('unpaid');
});

test('provider currency product amount and owner mismatches cannot grant access', function ($path,$value) {
    ($this->fakePolar)(); $this->postJson('/api/billing/invoices',['method'=>'global','consent'=>true])->assertOk();
    data_set($this->invoiceState,$path,$value);
    ($this->webhook)()->assertStatus(503);
    expect(SoftwareBilling::active($this->manager))->toBeFalse(); expect(PaymentOrder::first()->status)->toBe('unpaid');
})->with([['currency','etb'],['net_amount',1],['product_id','10000000-0000-4000-8000-000000000099'],['paid',false]]);

test('current provider state wins over an old delivery and expiry closes reports', function () {
    ($this->fakePolar)(); $this->postJson('/api/billing/invoices',['method'=>'global','consent'=>true])->assertOk();
    ($this->webhook)()->assertStatus(202);
    $this->subState['status']='past_due'; $this->subState['modified_at']=now()->addSecond()->toIso8601String();
    ($this->webhook)('subscription.updated','evt_late_old_name')->assertStatus(202);
    expect(SoftwareBilling::active($this->manager))->toBeFalse();
    $this->subState['status']='active'; $this->subState['modified_at']=now()->subSecond()->toIso8601String();
    ($this->webhook)('subscription.active','evt_older_snapshot')->assertStatus(202);
    expect(SoftwareBilling::active($this->manager))->toBeFalse();
    SoftwareSubscription::first()->update(['status'=>'active','current_period_end'=>now()->subSecond()]);
    $this->getJson('/api/billing/insights')->assertStatus(402);
});

test('refund revocation remains sticky across later active subscription updates', function () {
    ($this->fakePolar)(); $this->postJson('/api/billing/invoices',['method'=>'global','consent'=>true])->assertOk(); ($this->webhook)()->assertStatus(202);
    $this->invoiceState['refunded_amount']=900; $this->invoiceState['status']='refunded';
    ($this->webhook)('order.refunded','evt_refund')->assertStatus(202);
    expect(SoftwareBilling::active($this->manager))->toBeFalse(); expect(PaymentOrder::first()->status)->toBe('refunded');
    ($this->webhook)('subscription.active','evt_still_active')->assertStatus(202);
    expect(SoftwareBilling::active($this->manager))->toBeFalse();
});

test('renewal invoices are recorded separately and an old refund does not revoke a newer period', function () {
    ($this->fakePolar)(); $this->postJson('/api/billing/invoices',['method'=>'global','consent'=>true])->assertOk(); ($this->webhook)()->assertStatus(202);
    $old=$this->invoiceState;
    $this->travelTo(now()->addMonthNoOverflow());
    $this->subState['modified_at']=now()->toIso8601String(); $this->subState['current_period_start']=now()->toIso8601String(); $this->subState['current_period_end']=now()->addMonthNoOverflow()->toIso8601String();
    $this->invoiceState['id']='10000000-0000-4000-8000-000000000008'; $this->invoiceState['created_at']=now()->toIso8601String(); $this->invoiceState['checkout_id']=null;
    ($this->webhook)('order.paid','evt_renew',$this->invoiceState['id'])->assertStatus(202);
    expect(PaymentOrder::count())->toBe(2); expect(SoftwareBilling::active($this->manager))->toBeTrue();
    $this->invoiceState=$old; $this->invoiceState['refunded_amount']=900; $this->invoiceState['status']='refunded';
    ($this->webhook)('order.refunded','evt_old_refund')->assertStatus(202);
    expect(SoftwareBilling::active($this->manager))->toBeTrue();
});

test('global reservations require eligibility and keep a separately priced USD invoice', function () {
    ($this->fakePolar)();
    $booking=app(BookingService::class)->create($this->manager,['type'=>'desk','resource_pid'=>Desk::first()->pid,'start_datetime'=>'2026-12-17T09:00','end_datetime'=>'2026-12-17T10:00','request_key'=>(string)Str::uuid()]);
    $this->postJson('/api/bookings/'.$booking->pid.'/payment',['method'=>'global'])->assertStatus(503);
    config(['billing.polar_reservations_approved'=>true]);
    $this->postJson('/api/bookings/'.$booking->pid.'/payment',['method'=>'global'])->assertOk()->assertJsonPath('amount','1.00')->assertJsonPath('currency','USD');
    expect($booking->fresh()->total_amount)->toBe('120.00');
    $this->invoiceState=array_replace($this->invoiceState,['product_id'=>$this->reservationProduct,'net_amount'=>100,'subscription_id'=>null]);
    ($this->webhook)()->assertStatus(202); expect(PaymentOrder::first()->status)->toBe('paid');
});

test('reports enforce expiry assigned spaces and CSV formula neutralization', function () {
    $this->getJson('/api/billing/export')->assertStatus(402);
    SoftwareSubscription::create(['user_id'=>$this->manager->id,'provider'=>'telebirr','status'=>'active','current_period_end'=>now()->addMonth()]);
    $other=User::factory()->create(); $other->forceFill(['role'=>'space_manager'])->save();
    $foreign=Space::orderBy('id')->skip(1)->firstOrFail(); $foreign->update(['manager_id'=>$other->id]);
    $ownDesk=Desk::where('space_id',Space::first()->id)->firstOrFail(); $ownDesk->update(['name'=>'=FORMULA()']);
    foreach ([$ownDesk,Desk::where('space_id',$foreign->id)->firstOrFail()] as $desk) app(BookingService::class)->create($this->member,[
        'type'=>'desk','resource_pid'=>$desk->pid,'start_datetime'=>'2026-12-17T09:00','end_datetime'=>'2026-12-17T10:00','request_key'=>(string)Str::uuid(),'notes'=>'Private member note']);
    $this->getJson('/api/billing/insights')->assertOk()->assertJsonPath('reservations',1);
    $csv=$this->get('/api/billing/export')->assertOk()->streamedContent();
    expect($csv)->toContain("'=FORMULA()")->not->toContain('Private member note')->not->toContain($foreign->name)->not->toContain($this->member->email);
});

test('a cancelled reservation cannot expose the checkout created while cancellation was in flight', function () {
    config(['billing.polar_reservations_approved'=>true]);
    $booking=app(BookingService::class)->create($this->manager,['type'=>'desk','resource_pid'=>Desk::first()->pid,'start_datetime'=>'2026-12-17T09:00','end_datetime'=>'2026-12-17T10:00','request_key'=>(string)Str::uuid()]);
    Http::fake(function ($r) use ($booking) {
        if (str_contains($r->url(),'/products/')) return Http::response(['id'=>$this->reservationProduct,'organization_id'=>$this->org,'is_archived'=>false,'is_recurring'=>false]);
        $booking->update(['status'=>'cancelled']);
        return Http::response(['id'=>$this->checkout,'url'=>'https://sandbox.polar.sh/checkout/synthetic','expires_at'=>now()->addMinutes(20)->toIso8601String(),
            'product_id'=>$this->reservationProduct,'metadata'=>$r['metadata'],'external_customer_id'=>$r['external_customer_id'],'currency'=>'usd','amount'=>100,'discount_amount'=>0,'status'=>'open'],201);
    });
    $this->postJson('/api/bookings/'.$booking->pid.'/payment',['method'=>'global'])->assertConflict();
    expect(PaymentOrder::first()->checkout_url)->toBeNull(); expect(PaymentOrder::first()->checkout_state)->toBe('review');
    expect(PaymentOrder::first()->checkout_id)->toBe($this->checkout);
});

test('paid webhook arriving before checkout response cannot be overwritten by an unpaid UI session', function () {
    Http::fake(function ($r) {
        if (str_contains($r->url(),'/products/')) return Http::response(['id'=>$this->product,'organization_id'=>$this->org,'is_archived'=>false,'is_recurring'=>true,'recurring_interval'=>'month','recurring_interval_count'=>1]);
        if ($r->url()==='https://sandbox-api.polar.sh/v1/checkouts/') {
            $this->invoiceState['metadata']=['coworking_order'=>$r['metadata']['coworking_order']];
            ($this->webhook)()->assertStatus(202);
            return Http::response(['id'=>$this->checkout,'url'=>'https://sandbox.polar.sh/checkout/synthetic','expires_at'=>now()->addMinutes(20)->toIso8601String(),
                'product_id'=>$this->product,'metadata'=>$r['metadata'],'external_customer_id'=>$r['external_customer_id'],'currency'=>'usd','amount'=>900,'discount_amount'=>0,'status'=>'open'],201);
        }
        if (str_contains($r->url(),'/orders/')) return Http::response($this->invoiceState);
        if (str_contains($r->url(),'/subscriptions/')) return Http::response($this->subState);
        throw new RuntimeException('Unexpected path.');
    });
    $this->postJson('/api/billing/invoices',['method'=>'global','consent'=>true])->assertOk()->assertJsonPath('status','paid')->assertJsonPath('checkout_state','complete');
    expect(SoftwareBilling::active($this->manager))->toBeTrue();
});

test('customer portal is restricted to the authenticated customer and an exact sandbox destination', function () {
    ($this->fakePolar)();
    $this->postJson('/api/billing/portal',[])->assertConflict();
    $this->postJson('/api/billing/invoices',['method'=>'global','consent'=>true])->assertOk(); ($this->webhook)()->assertStatus(202);
    $this->postJson('/api/billing/portal',['external_customer_id'=>$this->member->pid])->assertOk()->assertJsonPath('url','https://sandbox.polar.sh/customer-portal/synthetic');
    Http::assertSent(fn ($r) => str_contains($r->url(),'/customer-sessions/') && $r['external_customer_id']===$this->manager->pid);
    $this->actingAs($this->member)->postJson('/api/billing/portal',[])->assertConflict();
});

test('an incompatible product never creates a hosted checkout', function () {
    Http::fake(['https://sandbox-api.polar.sh/v1/products/*'=>Http::response(['id'=>$this->product,'organization_id'=>'other','is_archived'=>false,'is_recurring'=>true,'recurring_interval'=>'month','recurring_interval_count'=>1])]);
    $this->postJson('/api/billing/invoices',['method'=>'global','consent'=>true])->assertStatus(503);
    Http::assertSentCount(1); expect(PaymentOrder::first()->checkout_state)->toBe('failed');
});

test('a cancelled plan can be bought again and late events from its old identity cannot revoke the new plan', function () {
    ($this->fakePolar)(); $this->postJson('/api/billing/invoices',['method'=>'global','consent'=>true])->assertOk(); ($this->webhook)()->assertStatus(202);
    $this->subState['status']='canceled'; ($this->webhook)('subscription.updated','evt_cancel')->assertStatus(202);
    $oldState=$this->subState; $oldOrder=$this->invoiceState;
    $this->checkout='10000000-0000-4000-8000-000000000010'; $this->remoteSubscription='10000000-0000-4000-8000-000000000011'; $this->remoteOrder='10000000-0000-4000-8000-000000000012';
    $this->subState=array_replace($this->subState,['id'=>$this->remoteSubscription,'status'=>'active','checkout_id'=>$this->checkout]);
    $this->invoiceState=array_replace($this->invoiceState,['id'=>$this->remoteOrder,'subscription_id'=>$this->remoteSubscription,'checkout_id'=>$this->checkout]);
    $this->postJson('/api/billing/invoices',['method'=>'global','consent'=>true])->assertOk();
    ($this->webhook)('order.paid','evt_new_plan')->assertStatus(202);
    expect(SoftwareSubscription::count())->toBe(2); expect(SoftwareBilling::active($this->manager))->toBeTrue();
    $this->subState=$oldState; $this->invoiceState=$oldOrder; $this->invoiceState['refunded_amount']=900; $this->invoiceState['status']='refunded';
    ($this->webhook)('order.refunded','evt_late_old_refund',$oldOrder['id'])->assertStatus(202);
    expect(SoftwareBilling::active($this->manager))->toBeTrue();
});
