<?php
use App\Models\{Booking,BookingFeedback,Space,User};
use App\Services\{BookingService,WorkspaceAi};
use Illuminate\Support\Facades\{DB,Http};
use Illuminate\Support\Str;

beforeEach(function(){
    $this->travelTo(\Carbon\Carbon::parse('2026-12-17 04:00:00','UTC'));
    $this->seed(\Database\Seeders\DemoSeeder::class);
    $this->member=User::where('email','member@example.test')->firstOrFail();
    $this->manager=User::where('email','manager@example.test')->firstOrFail();
    $this->desk=Space::firstOrFail()->desks()->firstOrFail();
    $this->booking=app(BookingService::class)->create($this->member,['type'=>'desk','resource_pid'=>$this->desk->pid,'start_datetime'=>'2026-12-18T10:00','end_datetime'=>'2026-12-18T11:00','notes'=>'secret booking note','request_key'=>(string)Str::uuid()]);
    $this->travel(2)->days();$this->actingAs($this->member);
    $this->url='/api/bookings/'.$this->booking->pid.'/feedback';
    $this->payload=['rating'=>4,'comment'=>'The room was quiet, but the chairs felt uncomfortable.','ai_consent'=>true];
    config(['ai.enabled'=>true,'ai.free_only'=>true,'ai.key'=>'synthetic-gemini-key']);Http::preventStrayRequests();
    $this->result=fn($data)=>['candidates'=>[['finishReason'=>'STOP','content'=>['parts'=>[['text'=>json_encode($data)]]]]]];
    $this->valid=['sentiment'=>'mixed','evidence'=>['The room was quiet','the chairs felt uncomfortable']];
    $this->fake=fn($data)=>Http::fake(['https://generativelanguage.googleapis.com/*'=>Http::response(($this->result)($data))]);
    $this->save=fn()=> $this->postJson($this->url,$this->payload)->assertCreated()->json('pid');
});
test('feedback is opt in stored once after a completed confirmed owned reservation',function(){
    $pid=($this->save)();$this->postJson($this->url,$this->payload)->assertConflict();
    $this->getJson('/api/feedback')->assertOk()->assertJsonPath('summary.count',1)->assertJsonPath('data.0.sentiment',null);
    expect(BookingFeedback::count())->toBe(1);expect(DB::table('ai_usage_windows')->count())->toBe(0);Http::assertNothingSent();
    $this->booking->update(['status'=>'cancelled']);$this->deleteJson('/api/feedback/'.$pid)->assertNoContent();$this->postJson($this->url,$this->payload)->assertConflict();
    $this->booking->update(['status'=>'confirmed','end_datetime'=>now()->addHour()]);$this->postJson($this->url,$this->payload)->assertConflict();
});
test('feedback validation and scope reject guests other members and unassigned operators',function(){
    $this->postJson($this->url,array_replace($this->payload,['rating'=>0]))->assertUnprocessable();
    $this->postJson($this->url,array_replace($this->payload,['comment'=>'short']))->assertUnprocessable();
    $pid=($this->save)();auth()->forgetGuards();$this->getJson('/api/feedback')->assertUnauthorized();
    $other=User::create(['name'=>'Other','email'=>'unassigned@example.test','password'=>'synthetic-password','role'=>'space_manager']);
    $this->actingAs($other)->getJson('/api/feedback')->assertJsonPath('summary.count',0);
    $this->postJson($this->url,$this->payload)->assertForbidden();
    $this->getJson('/api/feedback?space_pid='.$this->desk->space->pid)->assertForbidden();
    $this->postJson('/api/feedback/'.$pid.'/analyze',['consent'=>true])->assertForbidden();
    $this->deleteJson('/api/feedback/'.$pid)->assertForbidden();Http::assertNothingSent();
});
test('assigned operator sees feedback without account or private booking context',function(){
    $pid=($this->save)();$response=$this->actingAs($this->manager)->getJson('/api/feedback?space_pid='.$this->desk->space->pid)->assertOk()->assertJsonPath('summary.count',1)->assertJsonPath('data.0.can_delete',false);
    expect($response->getContent())->not->toContain($this->member->email,$this->member->name,'secret booking note');
    $this->deleteJson('/api/feedback/'.$pid)->assertForbidden();
});
test('sentiment sends only consented comment and stores exact evidence without changing booking',function(){
    $pid=($this->save)();($this->fake)($this->valid);$before=$this->booking->fresh()->getAttributes();
    $this->actingAs($this->manager)->postJson('/api/feedback/'.$pid.'/analyze',['consent'=>true])->assertOk()->assertJsonPath('sentiment','mixed')->assertJsonPath('evidence.0','The room was quiet')->assertJsonPath('remaining',3);
    Http::assertSent(function($r){$context=json_decode($r->data()['contents'][0]['parts'][0]['text'],true);return $context===['comment'=>$this->payload['comment']] && $r->url()==='https://generativelanguage.googleapis.com/v1beta/models/'.WorkspaceAi::MODEL.':generateContent';});
    $this->postJson('/api/feedback/'.$pid.'/analyze',['consent'=>true])->assertOk();Http::assertSentCount(1);
    expect($this->booking->fresh()->getAttributes())->toBe($before);
    $this->actingAs($this->member)->deleteJson('/api/feedback/'.$pid)->assertNoContent();expect(BookingFeedback::count())->toBe(0);
});
test('saved permission and explicit analyze action are both necessary',function(){
    $this->payload['ai_consent']=false;$pid=($this->save)();
    $this->postJson('/api/feedback/'.$pid.'/analyze',['consent'=>true])->assertConflict();
    BookingFeedback::where('pid',$pid)->update(['ai_consent'=>true]);
    $this->postJson('/api/feedback/'.$pid.'/analyze',['consent'=>false])->assertUnprocessable();
    config(['ai.free_only'=>false]);$this->postJson('/api/feedback/'.$pid.'/analyze',['consent'=>true])->assertStatus(503);
    Http::assertNothingSent();expect(DB::table('ai_usage_windows')->count())->toBe(0);
});
test('unsupported labels invented quotes repeated quotes and extra fields are rejected',function($invalid){
    $pid=($this->save)();($this->fake)($invalid);
    $this->postJson('/api/feedback/'.$pid.'/analyze',['consent'=>true])->assertStatus(502);
    expect(BookingFeedback::first()->sentiment)->toBeNull();expect(DB::table('ai_usage_windows')->sum('used'))->toBe(3);
})->with([
    [['sentiment'=>'happy','evidence'=>['The room was quiet']]],
    [['sentiment'=>'positive','evidence'=>['Wonderful internet speeds']]],
    [['sentiment'=>'positive','evidence'=>['The room was quiet','The room was quiet']]],
    [['sentiment'=>'positive','evidence'=>[]]],
    [['sentiment'=>'positive','evidence'=>['The room was quiet'],'action'=>'refund']],
]);
test('deleted feedback and revoked operator permission discard an in flight result',function($change){
    $pid=($this->save)();$this->actingAs($this->manager);
    Http::fake(function()use($change){if($change==='delete')BookingFeedback::query()->delete();else $this->manager->forceFill(['role'=>'member'])->save();return Http::response(($this->result)($this->valid));});
    $this->postJson('/api/feedback/'.$pid.'/analyze',['consent'=>true])->assertStatus($change==='delete'?409:403);
    expect(BookingFeedback::whereNotNull('sentiment')->count())->toBe(0);
})->with(['delete','role']);
test('provider failure preserves written feedback and never returns debug details',function(){
    $pid=($this->save)();Http::fake(['*'=>Http::response(['debug'=>'private upstream details'],500)]);
    $response=$this->postJson('/api/feedback/'.$pid.'/analyze',['consent'=>true])->assertStatus(503);
    expect($response->getContent())->not->toContain('private upstream details','synthetic-gemini-key');
    expect(BookingFeedback::first()->comment)->toBe($this->payload['comment']);Http::assertSentCount(1);
});
