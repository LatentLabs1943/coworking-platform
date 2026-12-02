<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->string('role')->default('member')->index();
        });
        // Existing space owners retain their management capability.
        \Illuminate\Support\Facades\DB::table('users')->whereIn('id', \Illuminate\Support\Facades\DB::table('spaces')->select('manager_id'))->update(['role' => 'space_manager']);
        Schema::table('bookings', function (Blueprint $table) {
            $table->string('request_key', 80)->nullable();
            $table->string('payload_hash', 64)->nullable();
            $table->timestamp('cancelled_at')->nullable();
            $table->unique(['user_id', 'request_key']);
            $table->index(['bookable_type', 'bookable_id', 'status', 'start_datetime'], 'bookings_availability');
        });
        Schema::table('amenity_space', fn (Blueprint $table) => $table->unique(['amenity_id', 'space_id']));
        Schema::table('equipment_meeting_room', fn (Blueprint $table) => $table->unique(['equipment_id', 'meeting_room_id']));
    }

    public function down(): void
    {
        Schema::table('equipment_meeting_room', fn (Blueprint $table) => $table->dropUnique(['equipment_id', 'meeting_room_id']));
        Schema::table('amenity_space', fn (Blueprint $table) => $table->dropUnique(['amenity_id', 'space_id']));
        Schema::table('bookings', function (Blueprint $table) {
            $table->dropIndex('bookings_availability');
            $table->dropUnique(['user_id', 'request_key']);
            $table->dropColumn(['request_key', 'payload_hash', 'cancelled_at']);
        });
        Schema::table('users', fn (Blueprint $table) => $table->dropColumn('role'));
    }
};
