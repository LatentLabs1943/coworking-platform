<?php

namespace App\Services;

use App\Models\Booking;
use App\Models\Desk;
use App\Models\MeetingRoom;
use Carbon\CarbonImmutable as Date;
use Illuminate\Validation\ValidationException;

class AvailabilityService
{
    public const ZONE = 'Africa/Addis_Ababa';

    public function asset(string $type, string $pid): Desk|MeetingRoom
    {
        $class = match ($type) {
            'desk' => Desk::class,
            'meeting_room' => MeetingRoom::class,
            default => throw ValidationException::withMessages(['type' => 'Choose desk or meeting_room.']),
        };
        return $class::with('space')->where('pid', $pid)->firstOrFail();
    }

    public function interval(array $input): array
    {
        foreach (['start_datetime', 'end_datetime'] as $field) {
            $value = $input[$field] ?? '';
            if (! is_string($value) || ! preg_match('/^\d{4}-\d{2}-\d{2}T\d{2}:(00|30)$/D', $value)) {
                throw ValidationException::withMessages([$field => 'Use a local EAT date/time in half-hour increments.']);
            }
            try {
                $date = Date::createFromFormat('!Y-m-d\TH:i', $value, self::ZONE);
                if ($date->format('Y-m-d\TH:i') !== $value) {
                    throw new \InvalidArgumentException;
                }
            } catch (\Throwable) {
                throw ValidationException::withMessages([$field => 'Enter a valid date and time.']);
            }
            $dates[] = $date;
        }
        [$start, $end] = $dates;
        if ($start->lte(Date::now(self::ZONE)) || $start->gt(Date::now(self::ZONE)->startOfDay()->addDays(90)->endOfDay()) || $end->lte($start) || ! $start->isSameDay($end) || $start->diffInMinutes($end) > 480) {
            throw ValidationException::withMessages(['start_datetime' => 'Choose a future, same-day reservation of 30 minutes to 8 hours within the next 90 days.']);
        }
        return [$start, $end];
    }

    public function quote(Desk|MeetingRoom $asset, Date $start, Date $end): array
    {
        $windows = $asset->space->opening_hours[strtolower($start->format('l'))] ?? [];
        $inside = false;
        foreach ($windows as $window) {
            if ($start->format('H:i') >= $window['open'] && $end->format('H:i') <= $window['close']) {
                $inside = true;
            }
        }
        if ($asset->space->status->value !== 'active' || $asset->status->value !== 'available' || $asset->hourly_rate === null || ! $inside) {
            throw ValidationException::withMessages(['availability' => 'This resource is unavailable during these hours. Check opening windows and maintenance status.']);
        }
        // Decimal DB strings become integer cents, never client-supplied totals.
        $parts = explode('.', (string) $asset->hourly_rate);
        $hourlyCents = ((int) $parts[0]) * 100 + (int) str_pad($parts[1] ?? '', 2, '0');
        $minutes = (int) $start->diffInMinutes($end);
        $cents = intdiv($hourlyCents * $minutes + 30, 60);
        return ['currency' => 'ETB', 'minutes' => $minutes, 'hourly_rate' => number_format($hourlyCents / 100, 2, '.', ''), 'total_amount' => number_format($cents / 100, 2, '.', '')];
    }

    public function reservation(Desk|MeetingRoom $asset, array $input): array
    {
        $basis = $input['rate_basis'] ?? 'hourly';
        if ($basis === 'hourly') {
            [$start, $end] = $this->interval($input);
            return [$start, $end, $this->quote($asset, $start, $end)];
        }
        if (!$asset instanceof Desk || !in_array($basis, ['day', 'month'])) {
            throw ValidationException::withMessages(['rate_basis' => 'Day and month passes are available for desks only.']);
        }
        $date = $input['date'] ?? '';
        try {
            $first = Date::createFromFormat('!Y-m-d', $date, self::ZONE);
            if ($first->format('Y-m-d') !== $date || $first->gt(Date::now(self::ZONE)->startOfDay()->addDays(90))) throw new \InvalidArgumentException;
        } catch (\Throwable) {
            throw ValidationException::withMessages(['date' => 'Choose a valid start date within the next 90 days.']);
        }
        $windows = $asset->space->opening_hours[strtolower($first->format('l'))] ?? [];
        $rate = $basis === 'day' ? $asset->daily_rate : $asset->monthly_rate;
        if (!$windows || $rate === null || $asset->status->value !== 'available' || $asset->space->status->value !== 'active') {
            throw ValidationException::withMessages(['rate_basis' => 'This pass is not offered for that desk or start date.']);
        }
        $start = $first->setTimeFromTimeString($windows[0]['open']);
        if ($start->lte(Date::now(self::ZONE))) throw ValidationException::withMessages(['date' => 'Choose a date whose first opening is still in the future.']);
        $last = $basis === 'day' ? $first : $first->addMonthNoOverflow()->subDay();
        $lastWindows = $asset->space->opening_hours[strtolower($last->format('l'))] ?? [];
        while (!$lastWindows && $last->gt($first)) {
            $last = $last->subDay();
            $lastWindows = $asset->space->opening_hours[strtolower($last->format('l'))] ?? [];
        }
        $end = $last->setTimeFromTimeString($lastWindows[array_key_last($lastWindows)]['close']);
        return [$start, $end, ['currency' => 'ETB', 'rate_basis' => $basis, 'total_amount' => (string) $rate,
            'start_datetime' => $start->format('Y-m-d\TH:i'), 'end_datetime' => $end->format('Y-m-d\TH:i'),
            'renewal_date' => $basis === 'month' ? $first->addMonthNoOverflow()->format('Y-m-d') : null]];
    }

    public function maintenanceConflict(Desk|MeetingRoom $asset, Date $start, Date $end): bool
    {
        return $asset->maintenancePeriods()->whereNull('cancelled_at')
            ->where('starts_at', '<', $end->utc()->format('Y-m-d H:i:s'))
            ->where('ends_at', '>', $start->utc()->format('Y-m-d H:i:s'))->exists();
    }

    public function conflicts(Desk|MeetingRoom $asset, Date $start, Date $end): bool
    {
        return $asset->bookings()->whereIn('status', ['pending', 'confirmed'])
            ->where('start_datetime', '<', $end->utc()->format('Y-m-d H:i:s'))
            ->where('end_datetime', '>', $start->utc()->format('Y-m-d H:i:s'))->exists();
    }

    public function day(Desk|MeetingRoom $asset, string $date): array
    {
        try {
            $day = Date::createFromFormat('!Y-m-d', $date, self::ZONE);
            if ($day->format('Y-m-d') !== $date || $day->lt(Date::now(self::ZONE)->startOfDay()) || $day->gt(Date::now(self::ZONE)->startOfDay()->addDays(90))) {
                throw new \InvalidArgumentException;
            }
        } catch (\Throwable) {
            throw ValidationException::withMessages(['date' => 'Choose a valid date within the next 90 days.']);
        }
        $bookings = $asset->bookings()->whereIn('status', ['pending', 'confirmed'])
            ->where('start_datetime', '<', $day->addDay()->utc()->format('Y-m-d H:i:s'))
            ->where('end_datetime', '>', $day->utc()->format('Y-m-d H:i:s'))->get();
        $maintenance = $asset->maintenancePeriods()->whereNull('cancelled_at')
            ->where('starts_at', '<', $day->addDay()->utc()->format('Y-m-d H:i:s'))
            ->where('ends_at', '>', $day->utc()->format('Y-m-d H:i:s'))->get();
        $slots = [];
        for ($minute = 0; $minute < 1440; $minute += 30) {
            $start = $day->addMinutes($minute);
            $end = $start->addMinutes(30);
            if (! $end->isSameDay($start) || $start->lte(Date::now(self::ZONE))) {
                continue;
            }
            try {
                $quote = $this->quote($asset, $start, $end);
            } catch (ValidationException) {
                continue;
            }
            $busy = $bookings->contains(fn (Booking $booking) => $booking->start_datetime->lt($end) && $booking->end_datetime->gt($start));
            $blocked = $maintenance->contains(fn ($period) => $period->starts_at->lt($end) && $period->ends_at->gt($start));
            $slots[] = ['start' => $start->format('Y-m-d\TH:i'), 'end' => $end->format('Y-m-d\TH:i'), 'available' => ! $busy && !$blocked, 'reason' => $blocked ? 'maintenance' : ($busy ? 'reserved' : null), 'total_amount' => $quote['total_amount']];
        }
        return ['date' => $date, 'timezone' => self::ZONE, 'currency' => 'ETB', 'slots' => $slots];
    }
}
