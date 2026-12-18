<?php
namespace App\Http\Controllers;

use Illuminate\Support\Facades\DB;

class ReadinessController extends Controller
{
    public function __invoke()
    {
        try { DB::select('select 1'); $ready=true; }
        catch (\Throwable) { $ready=false; }
        return response()->json(['status'=>$ready?'ready':'unavailable'],$ready?200:503)
            ->header('Cache-Control','no-store, private');
    }
}
