<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
class SoftwareSubscription extends Model
{
    protected $guarded = ['id'];
    protected $casts = ['current_period_end'=>'datetime','provider_modified_at'=>'datetime','last_paid_order_created_at'=>'datetime','cancel_at_period_end'=>'boolean'];
}
