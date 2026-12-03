<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
return new class extends Migration {
    public function up(): void { Schema::table('bookings', fn (Blueprint $table) => $table->string('rate_basis')->default('hourly')); }
    public function down(): void { Schema::table('bookings', fn (Blueprint $table) => $table->dropColumn('rate_basis')); }
};
