<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Str;

class MaintenancePeriod extends Model
{
    protected $guarded = ['id'];
    protected $casts = ['starts_at' => 'immutable_datetime', 'ends_at' => 'immutable_datetime', 'cancelled_at' => 'immutable_datetime'];
    public function resource() { return $this->morphTo(); }
    protected static function booted(): void { static::creating(fn ($item) => $item->pid ??= (string) Str::orderedUuid()); }
}
