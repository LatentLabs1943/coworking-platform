<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('maintenance_periods', function (Blueprint $table) {
            $table->id();
            $table->uuid('pid')->unique();
            $table->morphs('resource');
            $table->timestamp('starts_at');
            $table->timestamp('ends_at');
            $table->string('reason', 255);
            $table->foreignId('created_by')->constrained('users');
            $table->timestamp('cancelled_at')->nullable();
            $table->timestamps();
        });
    }
    public function down(): void { Schema::dropIfExists('maintenance_periods'); }
};
