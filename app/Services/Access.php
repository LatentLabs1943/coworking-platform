<?php

namespace App\Services;

use App\Enums\RoleEnum;
use App\Models\Space;
use App\Models\User;

class Access
{
    public static function admin(?User $user): bool
    {
        return $user?->role === RoleEnum::ADMIN;
    }

    public static function manages(?User $user, Space $space): bool
    {
        return self::admin($user) || ($user?->role === RoleEnum::SPACE_MANANGER && $space->manager_id === $user->id);
    }

    public static function manage(?User $user, Space $space): void
    {
        abort_unless(self::manages($user, $space), 403, 'You cannot manage this space.');
    }

    public static function view(?User $user, Space $space): void
    {
        abort_unless($space->status->value === 'active' || self::manages($user, $space), 404);
    }
}
