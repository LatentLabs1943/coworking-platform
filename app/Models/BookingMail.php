<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Str;
class BookingMail extends Model
{
    protected $table = 'booking_mail';
    protected $guarded = ['id'];
    protected $casts = ['payload' => 'array', 'sent_at' => 'datetime'];
    protected static function booted(): void { static::creating(fn ($item) => $item->pid ??= (string) Str::orderedUuid()); }
}
