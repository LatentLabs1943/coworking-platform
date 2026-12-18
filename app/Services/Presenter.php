<?php
namespace App\Services;
use App\Models\{Booking, Desk, MeetingRoom, Space};
class Presenter
{
    public static function asset(Desk|MeetingRoom $asset): array
    {
        return ['pid'=>$asset->pid, 'name'=>$asset->name, 'type'=>$asset instanceof Desk ? 'desk':'meeting_room',
            'desk_type'=>$asset instanceof Desk ? $asset->type->value:null, 'space_pid'=>$asset->space->pid,
            'space_name'=>$asset->space->name, 'hourly_rate'=>$asset->hourly_rate, 'status'=>$asset->status->value,
            'daily_rate'=>$asset instanceof Desk ? $asset->daily_rate:null, 'monthly_rate'=>$asset instanceof Desk ? $asset->monthly_rate:null,
            'capacity'=>$asset instanceof MeetingRoom ? $asset->capacity:1,
            'equipment'=>$asset instanceof MeetingRoom ? $asset->equipment->map(fn($i)=>['pid'=>$i->pid,'name'=>$i->name])->all():[]];
    }
    public static function space(Space $space, $user=null): array
    {
        return ['pid'=>$space->pid,'name'=>$space->name,'location'=>$space->location,'description'=>$space->description,
            'status'=>$space->status->value,'opening_hours'=>$space->opening_hours??[], 'email'=>$space->email,
            'phone'=>$space->phone,'website'=>$space->website,'can_manage'=>Access::manages($user,$space), 'manager_pid'=>Access::admin($user)?$space->manager->pid:null,
            'amenities'=>$space->amenities->map(fn($i)=>['pid'=>$i->pid,'name'=>$i->name])->all(),
            'resources'=>$space->desks->concat($space->meeting_rooms)->map(fn($a)=>self::asset($a))->values()->all()];
    }
    public static function booking(Booking $b): array
    {
        return ['feedback_pid'=>$b->feedback?->pid,'pid'=>$b->pid,'booking_reference'=>$b->booking_reference,'resource'=>self::asset($b->bookable),
            'start_datetime'=>$b->start_datetime->setTimezone(AvailabilityService::ZONE)->format('Y-m-d\TH:i'),
            'end_datetime'=>$b->end_datetime->setTimezone(AvailabilityService::ZONE)->format('Y-m-d\TH:i'),
            'total_amount'=>$b->total_amount,'rate_basis'=>$b->rate_basis,'currency'=>'ETB','status'=>$b->status->value,'notes'=>$b->notes,
            'can_cancel'=>in_array($b->status->value,['pending','confirmed']) && $b->start_datetime->isFuture(),
            'cancelled_at'=>$b->cancelled_at?->toIso8601String(), 'payment_status'=>$b->paymentOrder?->status];
    }
}
