<?php

namespace App\Http\Controllers;

use App\Services\RealtimeUpdates;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Broadcast;

class RealtimeController extends Controller
{
    public function __invoke(Request $request)
    {
        abort_unless(RealtimeUpdates::enabled(), 503, 'Real-time updates are not configured.');
        $request->validate(['socket_id' => ['required', 'string', 'regex:/^\d{1,20}\.\d{1,20}$/'],
            'channel_name' => ['required', 'string', 'max:120', 'regex:/^private-(availability|studio|reservations)\.[A-Za-z0-9-]+$/']]);
        return response()->json(Broadcast::connection('pusher')->auth($request))->header('Cache-Control', 'no-store, private');
    }
}
