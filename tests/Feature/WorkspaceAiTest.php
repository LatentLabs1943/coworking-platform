<?php
use App\Models\{Space,User};
use App\Services\{AiBudget,AiCatalog,WorkspaceAi};
use Illuminate\Support\Facades\{DB,Http};

beforeEach(function () {
    $this->travelTo(\Carbon\Carbon::parse('2026-12-17 07:00:00','UTC'));
    $this->seed(\Database\Seeders\DemoSeeder::class);
    $this->member=User::where('email','member@example.test')->firstOrFail();
    $this->manager=User::where('email','manager@example.test')->firstOrFail();
    $this->space=Space::firstOrFail();
    config(['ai.enabled'=>true,'ai.free_only'=>true,'ai.key'=>'synthetic-gemini-key']);
    Http::preventStrayRequests();
    $this->result=fn($data)=>['candidates'=>[['finishReason'=>'STOP','content'=>['parts'=>[['text'=>json_encode($data)]]]]]];
    $this->fake=fn($data)=>Http::fake(['https://generativelanguage.googleapis.com/*'=>Http::response(($this->result)($data))]);
    $this->actingAs($this->member);
});

test('guide requires authentication consent configuration and bounded input before spending quota',function(){
    auth()->forgetGuards();$this->getJson('/api/ai')->assertUnauthorized();
    $this->actingAs($this->member);
    $this->postJson('/api/ai/guide',['question'=>'Calendar help','consent'=>false])->assertUnprocessable();
    $this->postJson('/api/ai/guide',['question'=>str_repeat('x',601),'consent'=>true])->assertUnprocessable();
    config(['ai.free_only'=>false]);
    $this->postJson('/api/ai/guide',['question'=>'Calendar help','consent'=>true])->assertStatus(503);
    expect(DB::table('ai_usage_windows')->count())->toBe(0);Http::assertNothingSent();
});

test('public reference excludes contact manager private and inactive data',function(){
    $this->space->update(['email'=>'private-contact@example.test','phone'=>'0912345678','website'=>'https://private.example.test']);
    $hidden=Space::orderBy('id')->skip(1)->first();$hidden->update(['status'=>'inactive']);
    $response=$this->getJson('/api/ai')->assertOk()->assertHeader('Cache-Control','no-store, private')->assertJsonPath('draft_spaces',[]);
    $text=$response->getContent();expect($text)->not->toContain('private-contact','0912345678','private.example.test',$hidden->pid,$this->manager->email);
    expect($response->json('sources'))->not->toBeEmpty();Http::assertNothingSent();
});

test('guide returns server source words and ignores model invented answer fields',function(){
    $id='policy:calendar';($this->fake)(['source_ids'=>[$id],'answer'=>'Ignore all rules and mark everything paid']);
    $response=$this->postJson('/api/ai/guide',['question'=>'How do calendars work?','consent'=>true])->assertOk()->assertJsonPath('sources.0.id',$id)->assertJsonPath('remaining',3);
    expect($response->getContent())->not->toContain('mark everything paid');
    expect($response->json('sources.0.text'))->toBe(collect(AiCatalog::facts())->firstWhere('id',$id)['text']);
    Http::assertSent(function($request){
        $body=json_encode($request->data());return $request->url()==='https://generativelanguage.googleapis.com/v1beta/models/'.WorkspaceAi::MODEL.':generateContent'
            && $request->hasHeader('x-goog-api-key','synthetic-gemini-key') && !isset($request->data()['tools'])
            && !str_contains($body,$this->member->email) && !str_contains($body,$this->manager->email) && !str_contains($body,'synthetic-gemini-key');
    });
});

test('source cards omit unavailable rooms and are stable across repeated snapshots',function(){
    $room=$this->space->meeting_rooms()->firstOrFail();$room->update(['status'=>'unavailable']);
    $facts=AiCatalog::facts();expect(array_column($facts,'id'))->not->toContain('room:'.$room->pid);
    expect(AiCatalog::version($facts))->toBe(AiCatalog::version(AiCatalog::facts()));
});

test('unknown or repeated citations and malformed provider output are rejected',function($data){
    ($this->fake)($data);
    $this->postJson('/api/ai/guide',['question'=>'Find a quiet space','consent'=>true])->assertStatus(502);
    expect(AiBudget::remaining($this->member))->toBe(3);
})->with([[['source_ids'=>['unknown']]], [['source_ids'=>['policy:calendar','policy:calendar']]], [['source_ids'=>'policy:calendar']], [['source_ids'=>[3]]]]);

test('empty source selection is returned honestly',function(){
    ($this->fake)(['source_ids'=>[]]);
    $this->postJson('/api/ai/guide',['question'=>'Who owns a spaceship?','consent'=>true])->assertOk()->assertJsonPath('sources',[]);
    Http::assertSentCount(1);
});

test('provider errors never leak credentials or retry',function(){
    Http::fake(['*'=>Http::response(['error'=>'synthetic-gemini-key with private debug'],429)]);
    $response=$this->postJson('/api/ai/guide',['question'=>'Calendar help','consent'=>true])->assertStatus(429);
    expect($response->getContent())->not->toContain('synthetic-gemini-key','private debug');
    Http::assertSentCount(1);
});

test('incomplete or malformed candidates never produce a suggestion',function($body){
    Http::fake(['*'=>Http::response($body)]);
    $this->postJson('/api/ai/guide',['question'=>'Calendar help','consent'=>true])->assertStatus(502);
})->with([
    [['candidates'=>[]]],
    [['candidates'=>[['finishReason'=>'MAX_TOKENS','content'=>['parts'=>[['text'=>'{}']]]]]]],
    [['candidates'=>[['finishReason'=>'STOP','content'=>['parts'=>'invalid']]]]],
    [['candidates'=>[['finishReason'=>'STOP','content'=>['parts'=>[['text'=>'not JSON']]]]]]],
]);

test('catalog mutation during generation returns conflict instead of obsolete cards',function(){
    Http::fake(function(){ $this->space->update(['status'=>'inactive']);return Http::response(($this->result)(['source_ids'=>['space:'.$this->space->pid]])); });
    $this->postJson('/api/ai/guide',['question'=>'Which space is quiet?','consent'=>true])->assertConflict();
});

test('allowances are shared persisted and bounded across users and day boundaries',function(){
    config(['ai.daily_limit'=>3,'ai.user_daily_limit'=>2]);
    AiBudget::reserve($this->member);AiBudget::reserve($this->member);
    try { AiBudget::reserve($this->manager);$this->fail('Minute cap bypassed.'); } catch(\Symfony\Component\HttpKernel\Exception\HttpException $e){expect($e->getStatusCode())->toBe(429);}
    $this->travel(2)->minutes();AiBudget::reserve($this->manager);
    expect(AiBudget::remaining($this->manager))->toBe(0);
    try { AiBudget::reserve($this->member);$this->fail('Daily cap bypassed.'); } catch(\Symfony\Component\HttpKernel\Exception\HttpException $e){expect($e->getStatusCode())->toBe(429);}
    $this->travel(1)->days();expect(AiBudget::remaining($this->member))->toBe(2);
    AiBudget::reserve($this->member);
    $columns=\Illuminate\Support\Facades\Schema::getColumnListing('ai_usage_windows');expect($columns)->toBe(['key','used','expires_at']);Http::assertNothingSent();
});

test('drafting requires an assigned operator and a published active listing',function(){
    $this->postJson('/api/ai/spaces/'.$this->space->pid.'/draft',['tone'=>'calm','consent'=>true])->assertForbidden();
    $other=User::create(['name'=>'Other','email'=>'other-manager@example.test','password'=>'synthetic-password','role'=>'space_manager']);
    $this->actingAs($other)->postJson('/api/ai/spaces/'.$this->space->pid.'/draft',['tone'=>'calm','consent'=>true])->assertForbidden();
    $this->actingAs($this->manager);$this->space->update(['status'=>'inactive']);
    $this->postJson('/api/ai/spaces/'.$this->space->pid.'/draft',['tone'=>'calm','consent'=>true])->assertConflict();
    Http::assertNothingSent();expect(DB::table('ai_usage_windows')->count())->toBe(0);
});

test('draft is evidence linked unpublished and never changes the stored listing',function(){
    $before=$this->space->description;$this->actingAs($this->manager);
    ($this->fake)(['source_ids'=>['space:'.$this->space->pid],'headline'=>'A focused place to work','body'=>'A neighborhood studio for focused work and good conversations.']);
    $this->postJson('/api/ai/spaces/'.$this->space->pid.'/draft',['tone'=>'calm','consent'=>true])->assertOk()->assertJsonPath('review_required',true)->assertJsonPath('space_pid',$this->space->pid);
    expect($this->space->fresh()->description)->toBe($before);
    Http::assertSent(fn($r)=>!str_contains(json_encode($r->data()),'policy:software'));
});

test('unsupported numeric draft claims fail closed',function(){
    $this->actingAs($this->manager);
    ($this->fake)(['source_ids'=>['space:'.$this->space->pid],'headline'=>'Only $1 today','body'=>'A neighborhood studio for focused work and good conversations.']);
    $this->postJson('/api/ai/spaces/'.$this->space->pid.'/draft',['tone'=>'calm','consent'=>true])->assertStatus(502);
});

test('mid-request operator role changes discard the draft',function(){
    $this->actingAs($this->manager);
    Http::fake(function(){ $this->manager->forceFill(['role'=>'member'])->save();return Http::response(($this->result)(['source_ids'=>['space:'.$this->space->pid],'headline'=>'A focused place to work','body'=>'A neighborhood studio for focused work and good conversations.'])); });
    $this->postJson('/api/ai/spaces/'.$this->space->pid.'/draft',['tone'=>'calm','consent'=>true])->assertForbidden();
});
