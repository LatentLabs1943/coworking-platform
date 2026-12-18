<?php
namespace App\Http\Controllers;
use App\Models\{Booking,BookingFeedback,Desk,MeetingRoom,Space};
use App\Services\{Access,AiBudget,FeedbackSentiment,WorkspaceAi};
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class FeedbackController extends Controller
{
    private function response(array $data,int $status=200) { return response()->json($data,$status)->header('Cache-Control','no-store, private'); }
    private function find(Request $r,string $pid): BookingFeedback
    {
        $item=BookingFeedback::with('booking.bookable.space')->where('pid',$pid)->firstOrFail();
        abort_unless($item->booking->user_id===$r->user()->id || Access::manages($r->user(),$item->booking->bookable->space),403);
        return $item;
    }
    private function present(BookingFeedback $f,$user): array
    {
        return ['pid'=>$f->pid,'booking_pid'=>$f->booking->pid,'resource_name'=>$f->booking->bookable->name,'rating'=>$f->rating,'comment'=>$f->comment,'ai_consent'=>$f->ai_consent,
            'sentiment'=>$f->sentiment,'evidence'=>$f->evidence,'analysis_model'=>$f->analysis_model,'analyzed_at'=>$f->analyzed_at?->toIso8601String(),
            'created_at'=>$f->created_at->toIso8601String(),'can_delete'=>$f->booking->user_id===$user->id];
    }
    public function index(Request $r)
    {
        $data=$r->validate(['space_pid'=>'sometimes|string|max:64']);
        $query=BookingFeedback::with('booking.bookable.space');
        if (isset($data['space_pid'])) {
            $space=Space::where('pid',$data['space_pid'])->firstOrFail();Access::manage($r->user(),$space);
            $query->whereHas('booking',fn($b)=>$b->whereHasMorph('bookable',[Desk::class,MeetingRoom::class],fn($a)=>$a->where('space_id',$space->id)));
        } else $query->whereHas('booking',fn($b)=>$b->where('user_id',$r->user()->id));
        $summary=['count'=>(clone $query)->count(),'average_rating'=>(clone $query)->avg('rating'),'sentiment_counts'=>[]];
        foreach (['positive','neutral','mixed','negative'] as $label) $summary['sentiment_counts'][$label]=(clone $query)->where('sentiment',$label)->count();
        $page=$query->orderByDesc('id')->paginate(10);
        return $this->response(['data'=>$page->getCollection()->map(fn($f)=>$this->present($f,$r->user())),'current_page'=>$page->currentPage(),'last_page'=>$page->lastPage(),
            'summary'=>$summary,'ai_enabled'=>WorkspaceAi::enabled(),'remaining'=>AiBudget::remaining($r->user())]);
    }
    public function store(Request $r,string $pid)
    {
        $b=Booking::where('pid',$pid)->firstOrFail();abort_unless($b->user_id===$r->user()->id,403);
        abort_unless($b->status->value==='confirmed' && $b->end_datetime->lte(now()),409,'Feedback opens after a confirmed reservation has ended.');
        $data=$r->validate(['rating'=>'required|integer|between:1,5','comment'=>'required|string|min:20|max:1600','ai_consent'=>'required|boolean']);
        // Roll back the failed insert/savepoint before returning a duplicate conflict on PostgreSQL.
        try { $f=DB::transaction(fn()=>BookingFeedback::create($data+['booking_id'=>$b->id])); }
        catch (UniqueConstraintViolationException) { abort(409,'Feedback already exists for this reservation.'); }
        return $this->response($this->present($f->load('booking.bookable.space'),$r->user()),201);
    }
    public function destroy(Request $r,string $pid)
    {
        $f=$this->find($r,$pid);abort_unless($f->booking->user_id===$r->user()->id,403);
        $f->delete();return response()->noContent();
    }
    public function analyze(Request $r,string $pid,FeedbackSentiment $ai)
    {
        $r->validate(['consent'=>'required|accepted']);$f=$this->find($r,$pid);
        abort_unless($f->ai_consent,409,'The member has not opted in to AI analysis.');
        if ($f->sentiment!==null) return $this->response($this->present($f,$r->user())+['remaining'=>AiBudget::remaining($r->user())]);
        $result=$ai->analyze($r->user(),$f->comment);
        // Re-check consent, existence and current authorization after the external request.
        return DB::transaction(function()use($r,$pid,$f,$result){
            $current=BookingFeedback::where('pid',$pid)->lockForUpdate()->first();
            abort_unless($current && $current->ai_consent && hash_equals($f->comment,$current->comment),409,'Feedback changed or was removed; the suggestion was discarded.');
            $r->user()->refresh();$this->find($r,$pid);
            if ($current->sentiment===null) $current->fill($result+['analysis_model'=>WorkspaceAi::MODEL,'analyzed_at'=>now()])->save();
            return $this->response($this->present($current->load('booking.bookable.space'),$r->user())+['remaining'=>AiBudget::remaining($r->user())]);
        });
    }
}
