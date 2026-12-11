<?php
namespace App\Http\Controllers;
use App\Models\{Space,Desk,MeetingRoom,Equipment};
use App\Services\{Access,Presenter};
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
class ResourceController extends Controller
{
    private function model(Request $r): string { return str_contains($r->path(),'meeting-rooms') ? MeetingRoom::class:Desk::class; }
    public function index(Request $r)
    {
        $class=$this->model($r); $q=$class::with('space')->whereHas('space',fn($q)=>$q->where('status','active'));
        if($r->filled('space_pid')) $q->whereHas('space',fn($q)=>$q->where('pid',$r->string('space_pid')));
        return response()->json($q->paginate(20)->through(fn($a)=>Presenter::asset($a)));
    }
    public function show(Request $r,string $pid)
    {
        $class=$this->model($r); $a=$class::with('space')->where('pid',$pid)->firstOrFail(); Access::view($r->user(),$a->space);
        return response()->json(Presenter::asset($a));
    }
    public function store(Request $r) { $class=$this->model($r); return $this->save($r,new $class,201); }
    public function update(Request $r,string $pid) { $class=$this->model($r); return $this->save($r,$class::where('pid',$pid)->firstOrFail()); }
    private function save(Request $r,Desk|MeetingRoom $a,int $status=200)
    {
        if($a->exists) Access::manage($r->user(),$a->space);
        $room=$a instanceof MeetingRoom;
        $data=$r->validate(['name'=>'required|string|max:120','space_pid'=>'required|exists:spaces,pid',
            'hourly_rate'=>'required|numeric|decimal:0,2|min:0|max:99999.99',
            'daily_rate'=>$room?'prohibited':'sometimes|nullable|numeric|decimal:0,2|min:0|max:999999.99',
            'monthly_rate'=>$room?'prohibited':'sometimes|nullable|numeric|decimal:0,2|min:0|max:999999.99',
            'status'=>$room?'required|in:available,unavailable,maintenance':'required|in:available,in_use,under_maintenance',
            'capacity'=>$room?'required|integer|min:1|max:500':'prohibited',
            'type'=>$room?'prohibited':'required|in:hot_desk,dedicated_desk',
            'equipment'=>$room?'sometimes|array|max:20':'prohibited','equipment.*'=>'exists:equipment,pid']);
        $space=Space::where('pid',$data['space_pid'])->firstOrFail(); Access::manage($r->user(),$space);
        abort_if($a->exists && $a->space_id!==$space->id,422,'A resource cannot move between spaces.');
        DB::transaction(function()use($a,$data,$space,$room){
            if($a->exists) DB::table($a->getTable())->where('id',$a->id)->update(['name'=>DB::raw('name')]);
            $a->fill(collect($data)->except(['space_pid','equipment'])->all()); $a->space_id=$space->id; $a->save();
            if($room && array_key_exists('equipment',$data)) $a->equipment()->sync(Equipment::whereIn('pid',$data['equipment'])->pluck('id'));
        },5);
        app(\App\Services\RealtimeUpdates::class)->resource($a->fresh());
        return response()->json(Presenter::asset($a->fresh()),$status);
    }
    public function destroy(Request $r,string $pid)
    {
        $class=$this->model($r); $a=$class::where('pid',$pid)->firstOrFail(); Access::manage($r->user(),$a->space);
        DB::transaction(function()use($a){
            DB::table($a->getTable())->where('id',$a->id)->update(['name'=>DB::raw('name')]);
            $a->update(['status'=>$a instanceof MeetingRoom?'unavailable':'in_use']);
        },5);
        app(\App\Services\RealtimeUpdates::class)->resource($a->fresh());
        return response()->noContent();
    }
}
