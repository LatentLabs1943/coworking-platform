<?php
namespace App\Http\Controllers;
use App\Models\{Space,User};
use App\Services\{Access,Presenter,CatalogValidation};
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
class SpaceController extends Controller
{
    public function index(Request $r)
    {
        $q=Space::with(['amenities','desks.space','meeting_rooms.equipment','meeting_rooms.space'])->orderBy('name');
        if(!Access::admin($r->user())) $q->where(fn($q)=>$q->where('status','active')->orWhere(fn($q)=>$q->where('manager_id',$r->user()?->id)->whereRaw('? = ?',[$r->user()?->role?->value,'space_manager'])));
        if($r->filled('search')) $q->where(fn($q)=>$q->where('name','like','%'.mb_substr($r->string('search'),0,100).'%')->orWhere('location','like','%'.mb_substr($r->string('search'),0,100).'%'));
        $r->validate(['type'=>'nullable|in:desk,meeting_room', 'capacity'=>'nullable|integer|min:1|max:500']);
        if($r->filled('type') || $r->integer('capacity',1)>1) {
            $type=$r->input('type'); $capacity=$r->integer('capacity',1);
            $q->where(function($q)use($type,$capacity){
                if($type!=='meeting_room' && $capacity<=1) $q->whereHas('desks');
                if($type!=='desk') $q->orWhereHas('meeting_rooms',fn($r)=>$r->where('capacity','>=',$capacity));
                if($type==='desk' && $capacity>1) $q->whereRaw('1=0');
            });
        }
        $p=$q->paginate(12);
        return response()->json(['data'=>$p->getCollection()->map(fn($s)=>Presenter::space($s,$r->user())),'current_page'=>$p->currentPage(),'last_page'=>$p->lastPage()]);
    }
    public function show(Request $r,string $pid)
    {
        $s=Space::where('pid',$pid)->firstOrFail(); Access::view($r->user(),$s);
        return response()->json(Presenter::space($s,$r->user()));
    }
    public function store(Request $r)
    {
        abort_unless(Access::admin($r->user()),403,'Only an administrator can create spaces and assign managers.');
        return $this->save($r,new Space,201);
    }
    public function update(Request $r,string $pid)
    {
        $s=Space::where('pid',$pid)->firstOrFail(); Access::manage($r->user(),$s);
        return $this->save($r,$s);
    }
    private function save(Request $r,Space $s,int $status=200)
    {
        $data=$r->validate(['name'=>'required|string|max:120','location'=>'required|string|max:160','description'=>'required|string|max:255',
            'status'=>'required|in:active,inactive,pending','opening_hours'=>'required|array|max:7','email'=>'nullable|email|max:200',
            'phone'=>'nullable|string|max:40','website'=>'nullable|url:https|max:255',
            'amenities'=>'sometimes|array|max:20','amenities.*'=>'required|exists:amenities,pid','manager_pid'=>'sometimes|required|exists:users,pid']);
        CatalogValidation::hours($data['opening_hours']);
        if(!$s->exists || $r->has('manager_pid')) {
            abort_unless(Access::admin($r->user()),403);
            $manager=User::where('pid',$r->input('manager_pid'))->firstOrFail();
            abort_unless(in_array($manager->role->value,['space_manager','admin']),422,'Choose a manager or administrator.');
            $data['manager_id']=$manager->id;
        }
        DB::transaction(function()use($s,$data){
            $s->fill(collect($data)->except(['amenities','manager_pid'])->all())->save();
            if(array_key_exists('amenities',$data)) $s->amenities()->sync(\App\Models\Amenity::whereIn('pid',$data['amenities'])->pluck('id'));
        });
        app(\App\Services\RealtimeUpdates::class)->space($s->fresh());
        return response()->json(Presenter::space($s->fresh(),$r->user()),$status);
    }
    public function destroy(Request $r,string $pid)
    {
        $s=Space::where('pid',$pid)->firstOrFail(); Access::manage($r->user(),$s);
        $s->update(['status'=>'inactive']);
        app(\App\Services\RealtimeUpdates::class)->space($s->fresh());
        return response()->noContent();
    }
}
