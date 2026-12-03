<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Services\Access;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;

class AccountController extends Controller
{
    public function index(Request $request)
    {
        abort_unless(Access::admin($request->user()), 403);
        $data = $request->validate(['search' => 'nullable|string|max:100']);
        $query = User::query()->orderBy('name')->select(['pid', 'name', 'email', 'role']);
        if ($search = $data['search'] ?? null) $query->where(fn ($q) => $q->where('name', 'like', '%'.$search.'%')->orWhere('email', 'like', '%'.$search.'%'));
        return response()->json($query->paginate(20));
    }

    public function store(Request $request)
    {
        abort_unless(Access::admin($request->user()), 403);
        $data = $request->validate(['name' => 'required|string|max:120', 'email' => 'required|email|max:255|unique:users,email',
            'role' => ['required', Rule::in(['member', 'space_manager', 'admin'])],
            'password' => ['required', 'confirmed', Password::min(12)], 'current_password' => 'required|current_password:web']);
        $user = DB::transaction(function () use ($request, $data) {
            DB::table('users')->where('id', $request->user()->id)->update(['name' => DB::raw('name')]);
            abort_unless(Access::admin($request->user()->fresh()), 403);
            $user = new User(collect($data)->only(['name', 'email', 'password'])->all());
            $user->role = $data['role']; $user->save();
            return $user;
        }, 5);
        return response()->json($user->only(['pid', 'name', 'email', 'role']), 201);
    }

    public function update(Request $request, string $pid)
    {
        abort_unless(Access::admin($request->user()), 403);
        $data = $request->validate(['role' => ['required', Rule::in(['member', 'space_manager', 'admin'])], 'current_password' => 'required|current_password:web']);
        // Serialize role changes on the acting administrator, then on the target.
        $user = DB::transaction(function () use ($request, $pid, $data) {
            DB::table('users')->where('id', $request->user()->id)->update(['name' => DB::raw('name')]);
            $actor = $request->user()->fresh(); abort_unless(Access::admin($actor), 403);
            $user = User::where('pid', $pid)->lockForUpdate()->firstOrFail();
            abort_if($user->id === $actor->id && $data['role'] !== 'admin', 422, 'You cannot remove your own administrator access.');
            abort_if($data['role'] === 'member' && $user->spaces()->exists(), 422, 'Reassign this account’s spaces before removing management access.');
            $user->role = $data['role']; $user->save();
            // Role is read from the database on every request; no role token remains valid.
            return $user;
        }, 5);
        return response()->json($user->only(['pid', 'name', 'email', 'role']));
    }
}
