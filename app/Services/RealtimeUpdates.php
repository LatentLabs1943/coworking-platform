<?php

namespace App\Services;

use App\Models\{Desk, MeetingRoom, Space, User};
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Support\Facades\{Broadcast, DB, Log};

class RealtimeUpdates
{
    public static function enabled(): bool
    {
        return config('coworking.realtime_enabled')
            && collect(['key', 'secret', 'app_id'])->every(fn ($key) => ($value = config('broadcasting.connections.pusher.'.$key)) && $value !== 'disabled');
    }

    public static function publicConfig(): ?array
    {
        return self::enabled() ? ['key' => config('broadcasting.connections.pusher.key'), 'cluster' => config('broadcasting.connections.pusher.options.cluster')] : null;
    }

    public function resource(Desk|MeetingRoom $asset, ?User $owner = null): void
    {
        $this->publish($asset->space, ['resource_pid' => $asset->pid, 'type' => $asset instanceof Desk ? 'desk' : 'meeting_room'], $owner);
    }

    public function space(Space $space): void
    {
        $this->publish($space, ['resource_pid' => null, 'type' => null]);
    }

    private function publish(Space $space, array $payload, ?User $owner = null): void
    {
        if (!self::enabled()) return;
        // Copy identifiers only. Never serialize a model, member, note or reservation.
        $channels = [new PrivateChannel('availability.'.$space->pid), new PrivateChannel('studio.'.$space->pid)];
        if ($owner) $channels[] = new PrivateChannel('reservations.'.$owner->pid);
        DB::afterCommit(function () use ($channels, $payload) {
            try { Broadcast::connection('pusher')->broadcast($channels, 'availability.changed', $payload); }
            catch (\Throwable) {
                // SDK exceptions can contain credentials and request data.
                Log::warning('Real-time update unavailable; committed data is unaffected.');
            }
        });
    }
}
