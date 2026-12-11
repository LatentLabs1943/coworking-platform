<?php

use App\Models\{Space, User};
use App\Services\Access;
use Illuminate\Support\Facades\Broadcast;

Broadcast::channel('availability.{pid}', function (User $user, string $pid) {
    $space = Space::where('pid', $pid)->first();
    return $space && ($space->status->value === 'active' || Access::manages($user, $space));
});
Broadcast::channel('studio.{pid}', fn (User $user, string $pid) => ($space = Space::where('pid', $pid)->first()) && Access::manages($user, $space));
Broadcast::channel('reservations.{pid}', fn (User $user, string $pid) => hash_equals($user->pid, $pid));
