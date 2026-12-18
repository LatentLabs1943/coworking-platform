<?php
namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Str;

class BookingFeedback extends Model
{
    protected $table='booking_feedback';
    protected $guarded=['id'];
    protected $casts=['ai_consent'=>'boolean','evidence'=>'array','analyzed_at'=>'immutable_datetime','rating'=>'integer'];
    public function booking() { return $this->belongsTo(Booking::class); }
    protected static function booted(): void { static::creating(fn($item)=>$item->pid??=(string)Str::orderedUuid()); }
}
