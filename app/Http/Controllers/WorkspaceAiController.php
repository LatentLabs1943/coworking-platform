<?php
namespace App\Http\Controllers;
use App\Models\Space;
use App\Services\{Access,AiBudget,AiCatalog,WorkspaceAi};
use Illuminate\Http\Request;

class WorkspaceAiController extends Controller
{
    private function response(array $data) { return response()->json($data)->header('Cache-Control','no-store, private'); }
    public function show(Request $request)
    {
        $spaces=Space::where('status','active')->orderBy('id')->limit(8)->get();
        return $this->response(['enabled'=>WorkspaceAi::enabled(),'remaining'=>AiBudget::remaining($request->user()),'model'=>WorkspaceAi::MODEL,
            'sources'=>AiCatalog::facts(),'catalog_limited'=>Space::where('status','active')->count()>8,
            'draft_spaces'=>$spaces->filter(fn($s)=>Access::manages($request->user(),$s))->map(fn($s)=>['pid'=>$s->pid,'name'=>$s->name])->values()]);
    }
    public function guide(Request $request,WorkspaceAi $ai)
    {
        $data=$request->validate(['question'=>['required','string','min:3','max:600'],'consent'=>['required','accepted']]);
        $facts=AiCatalog::facts();$version=AiCatalog::version($facts);
        $result=$ai->generate($request->user(),'guide',$data['question'],$facts);
        abort_unless(hash_equals($version,AiCatalog::version(AiCatalog::facts())),409,'The catalog changed while preparing this answer. Ask again using the updated sources.');
        return $this->response($result+['remaining'=>AiBudget::remaining($request->user()),'generated_at'=>now()->toIso8601String()]);
    }
    public function draft(Request $request,string $pid,WorkspaceAi $ai)
    {
        $space=Space::where('pid',$pid)->firstOrFail(); Access::manage($request->user(),$space);
        abort_unless($space->status->value==='active',409,'Only published active listings can be sent for drafting.');
        $data=$request->validate(['tone'=>['required','in:calm,friendly,concise'],'consent'=>['required','accepted']]);
        $facts=AiCatalog::facts($pid);$version=AiCatalog::version($facts);
        $result=$ai->generate($request->user(),'draft',$data['tone'],$facts);
        Access::manage($request->user()->fresh(),$space->fresh());
        abort_unless(hash_equals($version,AiCatalog::version(AiCatalog::facts($pid))),409,'The listing changed. Review its current facts before requesting another draft.');
        return $this->response($result+['remaining'=>AiBudget::remaining($request->user()),'space_pid'=>$pid]);
    }
}
