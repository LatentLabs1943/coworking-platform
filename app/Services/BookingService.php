<?php

namespace App\Services;

use App\Models\Booking;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class BookingService
{
    public function __construct(private AvailabilityService $availability) {}

    public function create(User $user, array $input): Booking
    {
        $asset = $this->availability->asset($input['type'], $input['resource_pid']);
        Access::view($user, $asset->space);
        $canonical = array_intersect_key($input, array_flip(['type', 'resource_pid', 'start_datetime', 'end_datetime', 'notes']));
        if (($input['rate_basis'] ?? 'hourly') !== 'hourly') {
            $canonical = array_intersect_key($input, array_flip(['type', 'resource_pid', 'rate_basis', 'date', 'notes']));
        }
        ksort($canonical);
        $hash = hash('sha256', json_encode($canonical));
        return DB::transaction(function () use ($user, $input, $asset, $hash) {
            // First statement takes a write lock, including SQLite where FOR UPDATE
            // is ignored. Every reservation/cancellation and resource edit uses it.
            DB::table('users')->where('id', $user->id)->update(['name' => DB::raw('name')]);
            DB::table($asset->getTable())->where('id', $asset->id)->update(['name' => DB::raw('name')]);
            $asset->refresh()->load('space');
            $old = $user->bookings()->where('request_key', $input['request_key'])->first();
            if ($old) {
                abort_unless(hash_equals($old->payload_hash, $hash), 409, 'This request key was already used for a different reservation.');
                return $old->load('bookable.space');
            }
            [$start, $end, $quote] = $this->availability->reservation($asset, $input);
            abort_if($this->availability->maintenanceConflict($asset, $start, $end), 409, 'This resource has scheduled maintenance during these hours.');
            abort_if($this->availability->conflicts($asset, $start, $end), 409, 'Those hours were just reserved. Choose another time.');
            $booking = $asset->bookings()->create([
                'user_id' => $user->id,
                'booking_reference' => 'CW-'.Str::upper(Str::random(12)),
                'start_datetime' => $start->utc(), 'end_datetime' => $end->utc(),
                'total_amount' => $quote['total_amount'], 'rate_basis' => $input['rate_basis'] ?? 'hourly', 'status' => 'confirmed',
                'notes' => $input['notes'] ?? null,
                'request_key' => $input['request_key'], 'payload_hash' => $hash,
            ])->load('bookable.space');
            app(BookingMailDelivery::class)->record($booking, 'confirmed');
            app(RealtimeUpdates::class)->resource($asset, $user);
            return $booking;
        }, 5);
    }

    public function cancel(User $user, Booking $booking): Booking
    {
        $booking->load('bookable.space');
        abort_unless($booking->user_id === $user->id || Access::manages($user, $booking->bookable->space), 403);
        return DB::transaction(function () use ($booking) {
            $asset = $booking->bookable;
            DB::table($asset->getTable())->where('id', $asset->id)->update(['name' => DB::raw('name')]);
            $booking->refresh();
            if ($booking->status->value === 'cancelled') {
                return $booking->load('bookable.space');
            }
            abort_if($booking->start_datetime->lte(now()) || $booking->status->value === 'completed', 409, 'Only future reservations can be cancelled.');
            $booking->update(['status' => 'cancelled', 'cancelled_at' => now()]);
            app(BookingMailDelivery::class)->record($booking, 'cancelled');
            app(RealtimeUpdates::class)->resource($asset, $booking->user);
            return $booking->load('bookable.space');
        }, 5);
    }
}
