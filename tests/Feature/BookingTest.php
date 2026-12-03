<?php
use App\Models\{User,Space,Desk,Booking};
use App\Services\AvailabilityService;
use Illuminate\Support\Str;

beforeEach(function(){
    $this->travelTo(\Carbon\Carbon::parse('2026-12-02 05:00:00','UTC'));
    $this->seed(\Database\Seeders\DemoSeeder::class);
    $this->member=User::where('email','member@example.test')->first();
    $this->manager=User::where('email','manager@example.test')->first();
    $this->admin=User::where('email','admin@example.test')->first();
    $this->desk=Desk::where('name', 'Window desk')->orderBy('id')->firstOrFail();
    $this->payload=['type'=>'desk','resource_pid'=>$this->desk->pid,'start_datetime'=>'2026-12-03T09:00','end_datetime'=>'2026-12-03T10:30','request_key'=>(string)Str::uuid()];
});

test('quote ignores client totals and booking stores exact prices in UTC',function(){
    $this->actingAs($this->member)->postJson('/api/quote',$this->payload+['total_amount'=>'0.01'])->assertOk()->assertJsonPath('total_amount','180.00');
    $b=$this->postJson('/api/bookings',$this->payload+['total_amount'=>'0.01'])->assertCreated()->assertJsonPath('total_amount','180.00')->assertJsonPath('start_datetime','2026-12-03T09:00')->json();
    $this->assertDatabaseHas('bookings',['pid'=>$b['pid'],'start_datetime'=>'2026-12-03 06:00:00','status'=>'confirmed']);
});
test('overlapping bookings fail while adjacent intervals and other resources work',function(){
    $this->actingAs($this->member)->postJson('/api/bookings',$this->payload)->assertCreated();
    $this->postJson('/api/bookings',array_replace($this->payload,['request_key'=>(string)Str::uuid(),'start_datetime'=>'2026-12-03T10:00','end_datetime'=>'2026-12-03T11:00']))->assertConflict();
    $this->postJson('/api/bookings',array_replace($this->payload,['request_key'=>(string)Str::uuid(),'start_datetime'=>'2026-12-03T10:30','end_datetime'=>'2026-12-03T11:00']))->assertCreated();
    $this->postJson('/api/bookings',array_replace($this->payload,['request_key'=>(string)Str::uuid(),'resource_pid'=>Desk::where('id','!=',$this->desk->id)->orderBy('id')->first()->pid]))->assertCreated();
});
test('a request retry returns the same booking and changed payload conflicts',function(){
    $first=$this->actingAs($this->member)->postJson('/api/bookings',$this->payload)->assertCreated()->json('pid');
    $this->postJson('/api/bookings',$this->payload)->assertCreated()->assertJsonPath('pid',$first);
    $this->postJson('/api/bookings',$this->payload+['notes'=>'changed'])->assertConflict();
    expect(Booking::count())->toBe(1);
});
test('split opening hours and half hour boundaries are enforced',function($start,$end){
    $this->actingAs($this->member)->postJson('/api/bookings',array_replace($this->payload,['start_datetime'=>$start,'end_datetime'=>$end]))->assertUnprocessable();
})->with([
    ['2026-12-03T11:30','2026-12-03T13:30'],
    ['2026-12-03T07:30','2026-12-03T09:00'],
    ['2026-12-03T18:30','2026-12-03T19:30'],
    ['2026-12-03T09:15','2026-12-03T10:30'],
    ['2026-12-03T09:00','2026-12-03T09:00'],
    ['2026-12-02T07:00','2026-12-02T07:30'],
    ['2027-04-03T09:00','2027-04-03T10:00'],
    ['2026-02-30T09:00','2026-02-30T10:00'],
]);
test('availability reveals occupied times without member identity or notes',function(){
    $this->actingAs($this->member)->postJson('/api/bookings',$this->payload+['notes'=>'private note'])->assertCreated();
    $data=$this->getJson('/api/availability?'.http_build_query(['type'=>'desk','resource_pid'=>$this->desk->pid,'date'=>'2026-12-03']))->assertOk()->json();
    expect(collect($data['slots'])->firstWhere('start','2026-12-03T09:00')['available'])->toBeFalse();
    expect(collect($data['slots'])->firstWhere('start','2026-12-03T10:30')['available'])->toBeTrue();
    expect(json_encode($data))->not->toContain('private note')->not->toContain($this->member->email);
    expect(collect($data['slots'])->pluck('start')->all())->not->toContain('2026-12-03T12:00');
});
test('maintenance or inactive spaces refuse bookings',function(){
    $this->desk->update(['status'=>'under_maintenance']);
    $this->actingAs($this->member)->postJson('/api/bookings',$this->payload)->assertUnprocessable();
    $this->desk->update(['status'=>'available']);$this->desk->space->update(['status'=>'inactive']);
    $this->postJson('/api/bookings',$this->payload)->assertNotFound();
});
test('members can only view and cancel their own bookings',function(){
    $b=$this->actingAs($this->member)->postJson('/api/bookings',$this->payload)->assertCreated()->json();
    $other=User::factory()->create();$this->actingAs($other);
    $this->getJson('/api/bookings')->assertJsonCount(0,'data');
    $this->getJson('/api/bookings/'.$b['pid'])->assertForbidden();
    $this->postJson('/api/bookings/'.$b['pid'].'/cancel')->assertForbidden();
    $this->actingAs($this->member)->postJson('/api/bookings/'.$b['pid'].'/cancel')->assertOk()->assertJsonPath('status','cancelled');
    $this->postJson('/api/bookings/'.$b['pid'].'/cancel')->assertOk();
    $this->postJson('/api/bookings',array_replace($this->payload,['request_key'=>(string)Str::uuid()]))->assertCreated();
    $this->postJson('/api/bookings',$this->payload)->assertCreated()->assertJsonPath('status','cancelled');
    expect(Booking::count())->toBe(2);
});
test('members cannot mutate spaces assets shared catalogs or read studio reservations',function(){
    $this->actingAs($this->member)->putJson('/api/spaces/'.$this->desk->space->pid,[])->assertForbidden();
    $this->deleteJson('/api/desks/'.$this->desk->pid)->assertForbidden();
    $this->postJson('/api/equipment',['name'=>'Projector'])->assertForbidden();
    $this->getJson('/api/bookings?space_pid='.$this->desk->space->pid)->assertForbidden();
});
test('managers can edit their assets but cannot cross space boundaries',function(){
    $other=User::factory()->create();$other->forceFill(['role'=>'space_manager'])->save();
    $s=Space::orderBy('id')->skip(1)->first();$s->update(['manager_id'=>$other->id]);
    $a=$s->desks->first();
    $this->actingAs($this->manager)->putJson('/api/desks/'.$a->pid,[])->assertForbidden();
    $this->putJson('/api/desks/'.$this->desk->pid,['name'=>'Updated desk','space_pid'=>$this->desk->space->pid,'hourly_rate'=>'140.50','status'=>'available','type'=>'hot_desk'])->assertOk()->assertJsonPath('hourly_rate','140.50');
});
test('opening window validation rejects malformed and overlapping schedules',function(){
    $s=$this->desk->space;
    $data=['name'=>$s->name,'location'=>$s->location,'description'=>$s->description,'status'=>'active','opening_hours'=>['thursday'=>[['open'=>'08:00','close'=>'12:00'],['open'=>'11:00','close'=>'14:00']]]];
    $this->actingAs($this->manager)->putJson('/api/spaces/'.$s->pid,$data)->assertUnprocessable();
    $data['opening_hours']['thursday'][1]['open']='13:00';
    $this->putJson('/api/spaces/'.$s->pid,$data)->assertOk();
});
test('registration cannot grant manager privileges',function(){
    $this->postJson('/register',['name'=>'New member','email'=>'new@example.test','password'=>'strong-password','password_confirmation'=>'strong-password','role'=>'admin'])->assertCreated()->assertJsonPath('user.role','member');
});
test('admin can create spaces assign managers and clear relationships',function(){
    $s=$this->desk->space;
    $data=['name'=>'New studio','location'=>'Addis','description'=>'Test studio','status'=>'active','opening_hours'=>['monday'=>[]],'manager_pid'=>$this->manager->pid,'amenities'=>[]];
    $this->actingAs($this->admin)->postJson('/api/spaces',$data)->assertCreated()->assertJsonPath('name','New studio');
    $this->putJson('/api/spaces/'.$s->pid,$data)->assertOk()->assertJsonCount(0,'amenities');
});
test('room status and equipment serialize without enum errors',function(){
    $room=\App\Models\MeetingRoom::first();$room->update(['status'=>'maintenance']);
    $this->actingAs($this->manager)->getJson('/api/meeting-rooms/'.$room->pid)->assertOk()->assertJsonPath('status','maintenance');
});
test('guests cannot create reservations and disabled spaces are private',function(){
    $this->postJson('/api/bookings',$this->payload)->assertUnauthorized();
    $this->desk->space->update(['status'=>'inactive']);
    $this->getJson('/api/spaces/'.$this->desk->space->pid)->assertNotFound();
});
