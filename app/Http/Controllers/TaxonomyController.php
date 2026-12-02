<?php
namespace App\Http\Controllers;
use App\Models\{Amenity,Equipment};
use App\Services\Access;
use Illuminate\Http\Request;
class TaxonomyController extends Controller
{
    private function model(Request $r): string { return str_contains($r->path(),'amenities')?Amenity::class:Equipment::class; }
    public function index(Request $r) { $m=$this->model($r); return response()->json($m::orderBy('name')->get(['pid','name','description'])); }
    public function show(Request $r,string $pid) { $m=$this->model($r); return response()->json($m::where('pid',$pid)->firstOrFail(['pid','name','description'])); }
    public function store(Request $r) { $m=$this->model($r); return $this->save($r,new $m,201); }
    public function update(Request $r,string $pid) { $m=$this->model($r); return $this->save($r,$m::where('pid',$pid)->firstOrFail()); }
    private function save(Request $r,$item,int $status=200) {
        abort_unless(Access::admin($r->user()),403);
        $item->fill($r->validate(['name'=>'required|string|max:80','description'=>'nullable|string|max:255']))->save();
        return response()->json($item->only(['pid','name','description']),$status);
    }
    public function destroy(Request $r,string $pid) {
        abort_unless(Access::admin($r->user()),403); $m=$this->model($r); $m::where('pid',$pid)->firstOrFail()->delete(); return response()->noContent();
    }
}
