<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
class SoftwareSubscription extends Model
{
    protected static function booted()
    {
        static::creating(function ($subscription) {
            if ($subscription->provider === 'polar' && !\Illuminate\Support\Str::isUuid($subscription->provider_id ?? '')) throw new \LogicException('A provider subscription identity is required.');
            $subscription->source_key = $subscription->provider === 'telebirr' ? 'telebirr:'.$subscription->user_id : 'polar:'.$subscription->provider_id;
        });
    }
    protected $guarded = ['id'];
    protected $casts = ['current_period_end'=>'datetime','provider_modified_at'=>'datetime','last_paid_order_created_at'=>'datetime','cancel_at_period_end'=>'boolean'];
}
