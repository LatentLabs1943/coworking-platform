<?php
namespace App\Services;

use App\Models\{Desk,MeetingRoom};
use Carbon\CarbonImmutable as Date;
use Illuminate\Validation\ValidationException;

class CalendarAvailability
{
    /** Half-open range; occupied events intentionally contain no booking or member identifiers. */
    public function range(Desk|MeetingRoom $asset,string $start,string $end): array
    {
        $first=Date::parse($start,AvailabilityService::ZONE)->startOfDay();
        $last=Date::parse($end,AvailabilityService::ZONE)->startOfDay();
        $today=Date::now(AvailabilityService::ZONE)->startOfDay();
        if ($last->lte($first) || $first->diffInDays($last)>42 || $first->lt($today->startOfMonth()->subDays(7)) || $last->gt($today->addDays(132))) {
            throw ValidationException::withMessages(['start'=>'Choose a calendar range of at most 42 days within the booking horizon.']);
        }
        $bookings=$asset->bookings()->whereIn('status',['pending','confirmed'])->where('start_datetime','<',$last->utc())->where('end_datetime','>',$first->utc())->get();
        $maintenance=$asset->maintenancePeriods()->whereNull('cancelled_at')->where('starts_at','<',$last->utc())->where('ends_at','>',$first->utc())->get();
        $events=[];$now=Date::now(AvailabilityService::ZONE);$horizon=$today->addDays(90);
        for ($day=$first;$day->lt($last);$day=$day->addDay()) {
            foreach ($asset->space->opening_hours[strtolower($day->format('l'))]??[] as $window) {
                $close=$day->setTimeFromTimeString($window['close']);
                for ($time=$day->setTimeFromTimeString($window['open']);$time->lt($close);$time=$time->addMinutes(30)) {
                    $until=$time->addMinutes(30)->min($close);
                    $reserved=$bookings->contains(fn($b)=>$b->start_datetime->lt($until) && $b->end_datetime->gt($time));
                    $blocked=$maintenance->contains(fn($m)=>$m->starts_at->lt($until) && $m->ends_at->gt($time));
                    $state=$blocked?'maintenance':($reserved?'reserved':($time->lte($now)?'elapsed':($day->gt($horizon) || $asset->status->value!=='available' || $asset->space->status->value!=='active' || $asset->hourly_rate===null?'unavailable':'available')));
                    $from=$time->format('Y-m-d\TH:i');$to=$until->format('Y-m-d\TH:i');$i=count($events)-1;
                    if ($i>=0 && $events[$i]['state']===$state && $events[$i]['end']===$from) $events[$i]['end']=$to;
                    else $events[]=['start'=>$from,'end'=>$to,'state'=>$state];
                }
            }
        }
        return ['timezone'=>AvailabilityService::ZONE,'start'=>$start,'end'=>$end,'events'=>$events];
    }
}
