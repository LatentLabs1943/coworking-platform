<?php
namespace App\Services;
use App\Models\User;
use Illuminate\Support\Facades\DB;

class AiBudget
{
    private static function windows(User $user): array
    {
        $day=now('Africa/Addis_Ababa');
        return [
            'day:'.$day->format('Y-m-d')=>[min(12,max(0,(int)config('ai.daily_limit'))),$day->copy()->addDay()->startOfDay()],
            'minute:'.$day->format('Y-m-d-H-i')=>[min(2,max(0,(int)config('ai.minute_limit'))),$day->copy()->addMinute()->startOfMinute()],
            'user:'.$day->format('Y-m-d').':'.hash('sha256',(string)$user->id)=>[min(4,max(0,(int)config('ai.user_daily_limit'))),$day->copy()->addDay()->startOfDay()],
        ];
    }
    public static function remaining(User $user): int
    {
        $remaining=4;
        foreach (self::windows($user) as $key=>[$limit,$expires]) {
            if (str_starts_with($key,'minute:')) continue;
            $remaining=min($remaining,max(0,$limit-(int)DB::table('ai_usage_windows')->where('key',$key)->value('used')));
        }
        return $remaining;
    }
    public static function reserve(User $user): void
    {
        DB::transaction(function () use ($user) {
            // First operation writes: SQLite and PostgreSQL serialize the shared budget.
            DB::table('ai_usage_windows')->where('expires_at','<',now()->subDay())->delete();
            $windows=self::windows($user); ksort($windows);
            foreach ($windows as $key=>[$limit,$expires]) {
                DB::table('ai_usage_windows')->insertOrIgnore(['key'=>$key,'used'=>0,'expires_at'=>$expires->utc()]);
                $row=DB::table('ai_usage_windows')->where('key',$key)->lockForUpdate()->first();
                abort_if($row->used >= $limit,429,'The free AI allowance is used for this minute or day. Try later; published sources remain available.');
            }
            foreach ($windows as $key=>$_) DB::table('ai_usage_windows')->where('key',$key)->increment('used');
        },5);
    }
}
