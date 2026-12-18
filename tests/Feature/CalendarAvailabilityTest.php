<?php
use App\Models\{Space,User};
use App\Services\BookingService;

beforeEach(function(){
    $this->travelTo(\Carbon\Carbon::parse('2026-12-17 04:00:00','UTC'));
    $this->seed(\Database\Seeders\DemoSeeder::class);
    $this->space=Space::firstOrFail();$this->desk=$this->space->desks()->firstOrFail();
    $this->url='/api/availability/calendar?'.http_build_query(['type'=>'desk','resource_pid'=>$this->desk->pid,'start'=>'2026-12-01','end'=>'2027-01-12']);
});
test('calendar range shows contiguous available and reserved intervals without private data',function(){
    $member=User::where('email','member@example.test')->firstOrFail();
    $b=app(BookingService::class)->create($member,['type'=>'desk','resource_pid'=>$this->desk->pid,'start_datetime'=>'2026-12-18T10:00','end_datetime'=>'2026-12-18T11:00','notes'=>'private calendar note','request_key'=>(string)\Illuminate\Support\Str::uuid()]);
    $response=$this->getJson($this->url)->assertOk()->assertJsonPath('timezone','Africa/Addis_Ababa');
    $events=collect($response->json('events'));
    expect($events->contains(fn($e)=>$e===['start'=>'2026-12-18T10:00','end'=>'2026-12-18T11:00','state'=>'reserved']))->toBeTrue();
    expect($events->where('state','available')->count())->toBeGreaterThan(0);
    expect($events->where('state','elapsed')->count())->toBeGreaterThan(0);
    expect($response->getContent())->not->toContain($member->email,$b->pid,$b->booking_reference,'private calendar note');
    $b->update(['status'=>'cancelled']);expect(collect($this->getJson($this->url)->json('events'))->where('state','reserved'))->toHaveCount(0);
});
test('calendar respects maintenance split windows and resource unavailability',function(){
    $hours=$this->space->opening_hours;$hours['friday']=[['open'=>'08:00','close'=>'12:00'],['open'=>'13:00','close'=>'17:00']];$this->space->update(['opening_hours'=>$hours]);
    $this->desk->maintenancePeriods()->create(['pid'=>(string)\Illuminate\Support\Str::uuid(),'starts_at'=>'2026-12-18 06:00:00','ends_at'=>'2026-12-18 07:00:00','reason'=>'Private repair','created_by'=>User::first()->id]);
    $response=$this->getJson($this->url)->assertOk();$events=collect($response->json('events'))->filter(fn($e)=>str_starts_with($e['start'],'2026-12-18'));
    expect($events->where('state','maintenance')->first()['start'])->toBe('2026-12-18T09:00');
    expect($response->getContent())->not->toContain('Private repair');
    expect($events->contains(fn($e)=>$e['start']<'2026-12-18T13:00' && $e['end']>'2026-12-18T12:00'))->toBeFalse();
    $this->desk->update(['hourly_rate'=>null]);expect(collect($this->getJson($this->url)->json('events'))->where('state','available'))->toHaveCount(0);
});
test('calendar rejects excessive reversed invalid and inaccessible ranges',function(){
    $this->getJson(str_replace('2027-01-12','2027-01-13',$this->url))->assertUnprocessable();
    $this->getJson(str_replace('2027-01-12','2026-11-30',$this->url))->assertUnprocessable();
    $this->getJson(str_replace('2026-12-01','2026-02-30',$this->url))->assertUnprocessable();
    $this->space->update(['status'=>'inactive']);$this->getJson($this->url)->assertNotFound();
});
