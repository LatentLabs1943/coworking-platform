<?php

namespace App\Models;

use App\Enums\SpaceStatusEnum;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Str;

class Space extends Model
{
    use HasFactory;

    protected $fillable = [
        'pid',
        'name',
        'location',
        'description',
        'opening_hours',
        'status',
        'email',
        'phone',
        'website',
        'manager_id',
    ];

    protected $casts = [
        "status" => SpaceStatusEnum::class,
        "opening_hours" => 'array',
    ];

    public function manager()
    {
        return $this->belongsto(User::class, 'manager_id');
    }

    public function desks()
    {
        return $this->hasMany(Desk::class, 'space_id');
    }

    public function meeting_rooms()
    {
        return $this->hasMany(MeetingRoom::class, 'space_id');
    }

    public function amenities()
    {
        return $this->belongsToMany(Amenity::class);
    }

    protected static function booted()
    {
        static::creating(function ($space) {
            if (empty($space->pid)) {
                $space->pid = (string) Str::orderedUuid();
            }
        });
    }
}
