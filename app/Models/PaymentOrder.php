<?php
namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Str;

class PaymentOrder extends Model
{
    protected $guarded = ['id'];
    protected $attributes = ['status'=>'unpaid','provider'=>'telebirr','purpose'=>'reservation','currency'=>'ETB'];
    protected $hidden = ['receiver_number', 'receiver_name', 'verified_reference'];
    protected $casts = ['amount_minor' => 'integer', 'paid_at' => 'datetime', 'checkout_expires_at'=>'datetime', 'access_until'=>'datetime'];
    public function booking() { return $this->belongsTo(Booking::class); }
    protected static function booted()
    {
        static::creating(fn ($order) => $order->pid ??= (string) Str::orderedUuid());
    }
}
