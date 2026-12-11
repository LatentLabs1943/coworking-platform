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
            && collect(['key', 'secret', 'app_id'])->every(fn ($key) => ($value = config('broadcasting.connections.reverb.'.$key)) && $value !== 'disabled');
    }

    public static function publicConfig(): ?array
    {
        if (!self::enabled()) return null;
        $tls = str_starts_with(config('app.url'), 'https://');
        return ['key' => config('broadcasting.connections.reverb.key'), 'host' => parse_url(config('app.url'), PHP_URL_HOST),
            'port' => (int) (config('coworking.reverb_public_port') ?: parse_url(config('app.url'), PHP_URL_PORT) ?: ($tls ? 443 : 80)),
            'scheme' => $tls ? 'https' : 'http'];
    }

    public function resource(Desk|MeetingRoom $asset, ?User $owner = null): void
    {
        $this->publish($asset->space, ['resource_pid' => $asset->pid, 'type' => $asset instanceof Desk ? 'desk' : 'meeting_room'], $owner);
    }

    public function space(Space $space): void
    {
        $this->publish($space, ['resource_pid' => null, 'type' => null]);
    }

    public function probe(Space $space): bool
    {
        if (!self::enabled()) return false;
        return $this->send([new PrivateChannel('availability.'.$space->pid), new PrivateChannel('studio.'.$space->pid)], ['resource_pid' => null, 'type' => null]);
    }

    private function send(array $channels, array $payload): bool
    {
        try { Broadcast::connection('reverb')->broadcast($channels, 'availability.changed', $payload); return true; }
        catch (\Throwable) {
            Log::warning('Real-time update unavailable; committed data is unaffected.');
            return false;
        }
    }

    private function publish(Space $space, array $payload, ?User $owner = null): void
    {
        if (!self::enabled()) return;
        // Copy identifiers only. Never serialize a model, member, note or reservation.
        $channels = [new PrivateChannel('availability.'.$space->pid), new PrivateChannel('studio.'.$space->pid)];
        if ($owner) $channels[] = new PrivateChannel('reservations.'.$owner->pid);
        DB::afterCommit(fn () => $this->send($channels, $payload));
    }
}
