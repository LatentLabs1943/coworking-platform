<?php
namespace Database\Seeders;
use App\Models\{User,Space,Desk,MeetingRoom,Amenity,Equipment};
use App\Enums\RoleEnum;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
class DemoSeeder extends Seeder
{
    public function run(): void
    {
        if(!app()->environment(['local','testing'])) throw new \RuntimeException('Demo accounts are restricted to local/testing environments.');
        DB::transaction(function(){
            foreach(['admin'=>'Studio administrator','manager'=>'Hana, space manager','member'=>'Demo member'] as $role=>$name) {
                $user=User::firstOrCreate(['email'=>"$role@example.test"],['name'=>$name,'password'=>'Coworking-demo-2026']);
                $user->forceFill(['role'=>$role==='manager'?RoleEnum::SPACE_MANANGER->value:$role])->save();
                $users[$role]=$user;
            }
            foreach(['Fast Wi-Fi','Coffee bar','Backup power','Quiet zone','Bike parking'] as $name) $amenities[]=Amenity::firstOrCreate(['name'=>$name])->id;
            foreach(['Whiteboard','Display','Video conferencing'] as $name) $equipment[]=Equipment::firstOrCreate(['name'=>$name])->id;
            $hours=[];
            foreach(['monday','tuesday','wednesday','thursday','friday'] as $day) $hours[$day]=[['open'=>'08:00','close'=>'12:00'],['open'=>'13:00','close'=>'19:00']];
            $hours['saturday']=[['open'=>'09:00','close'=>'16:00']]; $hours['sunday']=[['open'=>'09:00','close'=>'16:00']];
            foreach([
                ['The Workshop','Bole, Addis Ababa','A bright neighborhood studio for focused work and good conversations.'],
                ['Highland House','Kazanchis, Addis Ababa','Quiet corners, generous tables and rooms made for your next big idea.']
            ] as [$name,$location,$description]) {
                $s=Space::firstOrCreate(['name'=>$name],['location'=>$location,'description'=>$description,'manager_id'=>$users['manager']->id,'opening_hours'=>$hours]);
                $s->amenities()->syncWithoutDetaching($amenities);
                foreach([['Window desk',120,'hot_desk'],['Focus desk',160,'dedicated_desk']] as [$desk,$rate,$type]) $s->desks()->firstOrCreate(['name'=>$desk],['hourly_rate'=>$rate,'daily_rate'=>$rate*6,'monthly_rate'=>$rate*120,'type'=>$type]);
                foreach([['The Huddle',4,350],['The Boardroom',10,650]] as [$name,$capacity,$rate]) {
                    $room=$s->meeting_rooms()->firstOrCreate(['name'=>$name],['hourly_rate'=>$rate,'capacity'=>$capacity]);
                    $room->equipment()->syncWithoutDetaching($equipment);
                }
            }
        });
    }
}
