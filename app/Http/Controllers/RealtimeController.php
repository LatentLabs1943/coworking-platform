<?php

namespace App\Http\Controllers;

use App\Services\RealtimeUpdates;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Broadcast;

class RealtimeController extends Controller
{
    public function probe(Request $request, RealtimeUpdates $updates)
    {
        abort_unless(\App\Services\Access::admin($request->user()), 403);
        $data = $request->validate(['space_pid' => 'required|string|max:64']);
        $space = \App\Models\Space::where('pid', $data['space_pid'])->firstOrFail();
        abort_unless($updates->probe($space), 503, 'Real-time delivery is unavailable.');
        return response()->json(['message' => 'A test refresh signal was accepted. No reservation or email was created.'])
            ->header('Cache-Control', 'no-store, private');
    }

    public function __invoke(Request $request)
    {
        abort_unless(RealtimeUpdates::enabled(), 503, 'Real-time updates are not configured.');
        $request->validate(['socket_id' => ['required', 'string', 'regex:/^\d{1,20}\.\d{1,20}$/'],
            'channel_name' => ['required', 'string', 'max:120', 'regex:/^private-(availability|studio|reservations)\.[A-Za-z0-9-]+$/']]);
        return response()->json(Broadcast::connection('reverb')->auth($request))->header('Cache-Control', 'no-store, private');
    }
}
