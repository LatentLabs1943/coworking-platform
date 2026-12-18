<?php
namespace App\Services;
use App\Models\Space;

class AiCatalog
{
    public static function facts(?string $only=null): array
    {
        $query=Space::where('status','active')->with(['amenities','meeting_rooms.equipment','desks'])->orderBy('id');
        if ($only) $query->where('pid',$only);
        $facts=[];
        foreach ($query->limit(8)->get() as $space) {
            $text=mb_substr($space->name,0,100).' — '.mb_substr($space->location,0,180).'. '.mb_substr($space->description ?? '',0,600);
            $amenities=$space->amenities->sortBy('id')->take(6)->map(fn($a)=>mb_substr($a->name,0,50))->implode(', ');
            if ($amenities) $text.=' Listed amenities: '.$amenities.'.';
            $facts[]=['id'=>'space:'.$space->pid,'space_pid'=>$space->pid,'title'=>$space->name,'text'=>$text];
            foreach ($space->meeting_rooms->filter(fn($room)=>$room->status->value==='available')->sortBy('id')->take(2) as $room) {
                $facts[]=['id'=>'room:'.$room->pid,'space_pid'=>$space->pid,'title'=>$space->name.' · '.$room->name,
                    'text'=>mb_substr($room->name,0,100).' at '.mb_substr($space->name,0,100).' has a listed capacity of '.$room->capacity.' people. Listed equipment: '.$room->equipment->sortBy('id')->take(6)->map(fn($e)=>mb_substr($e->name,0,50))->implode(', ').'. Catalog details do not confirm time-slot availability.'];
            }
        }
        if (!$only) foreach ([
            'availability'=>['Check your full stay','Use the availability calendar and a full-duration server quote before reserving. A catalog listing or AI selection does not guarantee availability or a final price.'],
            'cancellation'=>['Cancellations and history','Future pending or confirmed reservations can be cancelled. History is retained. Cancellation does not automatically refund a payment; contact the studio for payment review.'],
            'calendar'=>['Times and personal calendars','Times are displayed in East Africa Time (UTC+3). Google and Outlook links and iCalendar exports create calendar copies; later changes and cancellations do not automatically sync.'],
            'demo'=>['Fictional portfolio demo','Spaces and prices are fictional. Demo reservations do not grant physical workspace access. Do not transfer real money; Polar checkout is sandbox-only.'],
            'software'=>['Software plans are separate','Studio Plus is an operator software subscription. It does not purchase a desk or room reservation and never grants an administrator or manager role.'],
        ] as $id=>[$title,$text]) $facts[]=['id'=>'policy:'.$id,'space_pid'=>null,'title'=>$title,'text'=>$text];
        return $facts;
    }
    public static function version(array $facts): string { return hash('sha256',json_encode($facts,JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES)); }
}
